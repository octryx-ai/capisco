package ai.octryx.capisco.privacy;

import ai.octryx.capisco.appbuilder.pagecheck.SqlColumns;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static ai.octryx.capisco.privacy.SqlLineageScan.*;

/**
 * Which result columns of a statement carry a classified source column, and how: direct references inherit the mask
 * type, computed columns over a masked column are masked fully (COUNT excepted), names flow through subqueries, CTEs,
 * SELECT * and ClickHouse ARRAY JOIN.
 * Not an SQL parser: where it cannot tell, it errs on the masked side.
 */
public final class SqlLineage {

    private SqlLineage() {
    }

    /** A decision on a source column: type null means "explicitly not personal". */
    public record Classified(String table, String column, MaskType type) {
    }

    /** One entry of a top-level select list, for the page check. */
    public record Output(String name, MaskType type, boolean computed, String expression) {
    }

    /**
     * @param byName       result column name (lower case) - mask type
     * @param computed     names masked fully because they are computed from a masked column
     * @param maskUnnamed  an unnamed expression reads a masked column: unknown result columns are masked fully
     * @param named        every name a select list gives (for maskUnnamed)
     * @param outputs      the top-level select list
     * @param tables       the tables read (normalised)
     */
    public record Result(Map<String, MaskType> byName, Set<String> computed, boolean maskUnnamed, Set<String> named,
                         List<Output> outputs, Set<String> tables) {

        public static Result none() {
            return new Result(Map.of(), Set.of(), false, Set.of(), List.of(), Set.of());
        }

        /** The mask of a result column, null when it stays as it is. */
        public MaskType typeOf(String column) {
            String name = normal(column);
            MaskType t = byName.get(name);
            if (t != null) {
                return t;
            }
            return maskUnnamed && !named.contains(name) ? MaskType.FULL : null;
        }

        public boolean masksAnything() {
            return !byName.isEmpty() || maskUnnamed;
        }
    }

    private static final Pattern TRAILING_ALIAS = Pattern.compile("\\s+as\\s+(" + NAME + ")\\s*\\z", Pattern.CASE_INSENSITIVE);
    private static final Pattern INNER_AS = Pattern.compile("\\bas\\s+(" + NAME + ")(\\s*\\(\\s*\\d+(\\s*,\\s*\\d+)?\\s*\\))?", Pattern.CASE_INSENSITIVE);
    private static final Pattern CAST = Pattern.compile("::\\s*[A-Za-z_][A-Za-z0-9_ ]*(\\[\\])?(\\s*\\(\\s*\\d+(\\s*,\\s*\\d+)?\\s*\\))?");
    private static final Pattern DISTINCT = Pattern.compile("^\\s*distinct\\s+", Pattern.CASE_INSENSITIVE);
    private static final Pattern COUNT = Pattern.compile("^count\\s*\\((?:[^()]|\\([^()]*\\))*\\)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern PLAIN = Pattern.compile("^(?:" + NAME + ")(?:\\s*\\.\\s*(?:" + NAME + "))*$");
    private static final Pattern REF_WITH_NAME = Pattern.compile("^((?:" + NAME + ")(?:\\s*\\.\\s*(?:" + NAME + "))*)\\s+(" + NAME + ")$");

    public static Result analyse(String sql, Collection<Classified> classified) {
        if (sql == null || sql.isBlank()) {
            return Result.none();
        }
        String text = SqlColumns.withoutCommentsAndLiterals(sql);
        int[] depth = depths(text);

        // 1. the tables the statement reads, and the aliases they go by
        Map<String, String> aliases = new HashMap<>();   // alias -> table ("" for a subquery)
        Set<String> tables = new LinkedHashSet<>();
        readTables(text, depth, aliases, tables);

        // 2. the decisions on the columns of those tables
        Map<String, MaskType> names = new LinkedHashMap<>();
        Map<String, Map<String, MaskType>> decided = new HashMap<>(); // table -> column -> type (null = not personal)
        Map<String, Set<String>> decidedNames = new HashMap<>();
        for (Classified c : classified == null ? List.<Classified>of() : classified) {
            String table = normal(c.table());
            String column = normal(c.column());
            boolean read = false;
            for (String t : tables) {
                if (tableMatches(table, t)) {
                    decided.computeIfAbsent(t, k -> new HashMap<>()).put(column, c.type());
                    decidedNames.computeIfAbsent(t, k -> new LinkedHashSet<>()).add(column);
                    read = true;
                }
            }
            if (read && c.type() != null) {
                merge(names, column, c.type());
            }
        }

        // 3. select lists, inner ones included, until the masked names stop growing
        List<int[]> lists = selectLists(text, depth);
        List<int[]> arrayJoins = arrayJoinLists(text, depth);
        int innerDepth = Integer.MAX_VALUE; // the select lists a top-level SELECT * hands on, for the page check
        for (int[] span : lists) {
            if (span[2] > 0) {
                innerDepth = Math.min(innerDepth, span[2]);
            }
        }
        List<Output> inner = new ArrayList<>();
        boolean topStar = false;
        Set<String> computed = new LinkedHashSet<>();
        Set<String> named = new LinkedHashSet<>();
        List<Output> outputs = new ArrayList<>();
        boolean maskUnnamed = false;
        for (int pass = 0; pass < 8; pass++) {
            Map<String, MaskType> before = new LinkedHashMap<>(names);
            outputs.clear();
            inner.clear();
            for (int[] span : arrayJoins) {
                for (String entry : splitTopLevel(text.substring(span[0], span[1]))) {
                    Output out = entry(entry, names, decided, aliases);
                    if (out.name() != null && out.type() != null) {
                        named.add(out.name());
                        merge(names, out.name(), out.type());
                        if (out.computed()) {
                            computed.add(out.name());
                        }
                    }
                }
            }
            for (int[] span : lists) {
                for (String entry : splitTopLevel(text.substring(span[0], span[1]))) {
                    Output out = entry(entry, names, decided, aliases);
                    if (out.name() != null) {
                        named.add(out.name());
                        if (out.type() != null) {
                            merge(names, out.name(), out.type());
                            if (out.computed()) {
                                computed.add(out.name());
                            }
                        }
                    } else if (out.type() != null) {
                        maskUnnamed = true;
                    }
                    if (span[2] == 0) {
                        if (out.name() == null && out.type() == null) {
                            topStar = true;
                        } else {
                            outputs.add(out);
                        }
                    } else if (span[2] == innerDepth) {
                        inner.add(out);
                    }
                }
            }
            if (before.equals(names)) {
                break;
            }
        }
        if (topStar) {
            Set<String> listed = new HashSet<>();
            outputs.forEach(o -> listed.add(o.name()));
            for (Output o : inner) {
                if (o.name() != null && listed.add(o.name())) {
                    outputs.add(o);
                }
            }
        }
        return new Result(Map.copyOf(names), Set.copyOf(computed), maskUnnamed, Set.copyOf(named),
                List.copyOf(outputs), Set.copyOf(tables));
    }

    /** One select-list entry: its result name and what it carries. */
    private static Output entry(String raw, Map<String, MaskType> names, Map<String, Map<String, MaskType>> decided,
                                Map<String, String> aliases) {
        String entry = raw.trim();
        String name = entry.equals("*") || entry.endsWith("*") ? null : SqlColumns.nameOf(entry);
        String expr = DISTINCT.matcher(entry).replaceFirst("");
        Matcher alias = TRAILING_ALIAS.matcher(expr);
        if (alias.find()) {
            expr = expr.substring(0, alias.start());
        } else {
            Matcher ref = REF_WITH_NAME.matcher(expr.trim());
            if (ref.find() && !KEYWORDS.contains(normal(ref.group(2)))) {
                expr = ref.group(1);
            }
        }
        expr = CAST.matcher(expr).replaceAll("").trim();
        if (expr.equals("*") || expr.matches(".*\\.\\s*\\*")) {
            return new Output(null, null, false, entry);
        }
        if (COUNT.matcher(expr).matches()) {
            return new Output(name, null, false, entry);
        }
        if (PLAIN.matcher(expr).matches()) {
            MaskType t = refType(expr, names, decided, aliases);
            return new Output(name, t, false, entry);
        }
        // a computed column: masked fully as soon as it reads one masked name
        String scan = INNER_AS.matcher(expr).replaceAll(" ");
        Matcher r = DOTTED.matcher(scan);
        while (r.find()) {
            int after = skipWs(scan, r.end());
            if (after < scan.length() && scan.charAt(after) == '(') {
                continue; // a function name
            }
            String token = r.group();
            if (!token.contains(".") && KEYWORDS.contains(normal(token))) {
                continue;
            }
            if (refType(token, names, decided, aliases) != null) {
                return new Output(name, MaskType.FULL, true, entry);
            }
        }
        return new Output(name, null, false, entry);
    }

    /** The type of a column reference: through its table when it is qualified and decided there, else by name. */
    private static MaskType refType(String ref, Map<String, MaskType> names, Map<String, Map<String, MaskType>> decided,
                                    Map<String, String> aliases) {
        String[] parts = ref.split("\\s*\\.\\s*");
        String column = normal(parts[parts.length - 1]);
        if (parts.length > 1) {
            String qualifier = normal(String.join(".", java.util.Arrays.copyOf(parts, parts.length - 1)));
            String table = aliases.get(qualifier);
            if (table == null) {
                String last = normal(parts[parts.length - 2]);
                table = aliases.get(last);
            }
            if (table != null && !table.isEmpty()) {
                Map<String, MaskType> cols = decided.get(table);
                if (cols != null && cols.containsKey(column)) {
                    return cols.get(column);
                }
            }
        }
        return names.get(column);
    }

    private static void merge(Map<String, MaskType> names, String name, MaskType type) {
        MaskType old = names.get(name);
        names.put(name, old == null || old == type ? type : MaskType.FULL);
    }

    /**
     * Does a classified table name mean this table of the statement? Equal, or one is the other with a schema /
     * catalog in front ("sales.orders" and "orders", "hive.sales.orders" and "sales.orders") - the wider match is the
     * masked side.
     */
    public static boolean tableMatches(String classified, String read) {
        return classified.equals(read) || read.endsWith("." + classified) || classified.endsWith("." + read);
    }

    /** Lower case, quotes and blanks around dots removed. */
    public static String normal(String name) {
        if (name == null) {
            return "";
        }
        return name.replaceAll("\\s*\\.\\s*", ".").replace("\"", "").replace("`", "").trim().toLowerCase(Locale.ROOT);
    }
}
