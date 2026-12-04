package ai.octryx.capisco.tenant;

import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static ai.octryx.capisco.tenant.SqlWriteText.*;
import static ai.octryx.capisco.tenant.SqlWriteValueParser.valueFrom;
import static ai.octryx.capisco.tenant.SqlWriteValueParser.valueInSet;

/**
 * Keeps INSERT, UPDATE and DELETE inside the caller's tenant scope, the write-side counterpart to
 * {@link TenantFilterService}; global rows are never writable by tenant-bound users.
 */
@Service
public class TenantWriteGuard {

    private static final Logger log = LoggerFactory.getLogger(TenantWriteGuard.class);

    /** The statement kinds this service distinguishes. */
    public enum StatementKind {
        /** Reading - {@link TenantFilterService} is responsible for that. */
        READ,
        INSERT,
        UPDATE,
        DELETE,
        /** Neither the one nor the other safely recognisable. */
        UNCLEAR
    }

    private static final Pattern IDENTIFIER = Pattern.compile("[A-Za-z_][A-Za-z0-9_$]*");
    private static final Pattern TABLE_NAME =
            Pattern.compile("[A-Za-z_][A-Za-z0-9_$]*(?:\\.[A-Za-z_][A-Za-z0-9_$]*)?");

    private final TenantContextService tenants;
    private final SQLQueryModifier modifier;
    private final TenantBindingResolver tables;

    public TenantWriteGuard(TenantContextService tenants, SQLQueryModifier modifier,
                                  TenantBindingResolver tables) {
        this.tenants = tenants;
        this.modifier = modifier;
        this.tables = tables;
    }

    // ------------------------------------------------------------ Detection

    /** What kind of statement is this? What counts is the TEXT, not the setting {@code mode} on the node. */
    public static StatementKind kindOf(String sql) {
        if (sql == null || sql.isBlank()) {
            return StatementKind.UNCLEAR;
        }
        String firstWord = firstWord(sql);
        switch (firstWord) {
            case "INSERT": return StatementKind.INSERT;
            case "UPDATE": return StatementKind.UPDATE;
            case "DELETE": return StatementKind.DELETE;
            case "SELECT": case "TABLE": case "VALUES": return StatementKind.READ;
            case "WITH":
                // A WITH can end reading ("WITH x AS (...) SELECT ...") or writing ("WITH x AS
                // (...) DELETE FROM y").
                return atTopLevel(sql.trim(),
                        Pattern.compile("\\b(INSERT|UPDATE|DELETE|MERGE)\\b", Pattern.CASE_INSENSITIVE),
                        0, SQLQueryModifier.depthProfile(sql.trim())) != null
                        ? StatementKind.UNCLEAR : StatementKind.READ;
            default: return StatementKind.UNCLEAR;
        }
    }

    /** Short form: does this statement change data? */
    public static boolean isWriting(String sql) {
        StatementKind kind = kindOf(sql);
        return kind == StatementKind.INSERT || kind == StatementKind.UPDATE || kind == StatementKind.DELETE;
    }

    // -------------------------------------------------------------- Checking

    /** Checks a writing statement and returns the version that may be executed. */
    public String check(String sql, Object[] parameters, DataSource source,
                          TenantFilterService.Mode mode) {
        if (sql == null || sql.isBlank() || mode == TenantFilterService.Mode.OFF) {
            return sql;
        }
        String column = source != null ? source.getTenantColumn() : null;
        if (column == null || column.isBlank()) {
            // Source without a tenant column. Nothing to separate only if somebody said so - a user
            // column (rows per person) or the explicit tenant-free declaration.
            boolean declared = source == null
                    || (source.getUserColumn() != null && !source.getUserColumn().isBlank())
                    || TenantFilterService.isTenantFree(source);
            if (!declared && !kindOf(sql.trim()).equals(StatementKind.READ) && tenants.restrictedCaller()) {
                throw new ForeignTenantException("The data source '" + source.getName()
                        + "' declares no tenant column, so this write cannot be held to your tenants.",
                        ForeignTenantException.KEY_NOT_VERIFIABLE);
            }
            return sql;
        }
        if (!IDENTIFIER.matcher(column).matches()) {
            throw new IllegalStateException("The tenant column '" + column
                    + "' is not a valid column name - please correct it on the data source.");
        }

        Set<String> allowedValues = visibleValues(source, mode);
        if (allowedValues == null) {
            return sql;             // ADMIN, or a run without a logged-in user
        }

        String text = sql.trim();
        StatementKind kind = kindOf(text);
        switch (kind) {
            case READ:
                return sql;         // belongs to the read filter
            case INSERT:
                checkInsert(text, parameters, source, column, allowedValues);
                return sql;
            case UPDATE:
                return checkUpdate(text, parameters, source, column, allowedValues, sql);
            case DELETE:
                return checkDelete(text, source, column, allowedValues, sql);
            default:
                throw new ForeignTenantException(
                        "This statement cannot be checked against the tenant boundary and was rejected."
                        + " Only INSERT, UPDATE and DELETE can be verified.",
                        ForeignTenantException.KEY_NOT_VERIFIABLE);
        }
    }

    /**
     * The values that may be written into.
     *
     * @return {@code null} when there is no restriction - ADMIN, or a run
     *         without a logged-in user in mode AUTOMATIC
     */
    private Set<String> visibleValues(DataSource source, TenantFilterService.Mode mode) {
        TenantKeyKind keyKind = TenantKeyKind.from(source.getTenantKeyKind(),
                source.getTenantKeyProperty());
        Optional<Set<String>> visible;
        try {
            visible = tenants.visibleTenantKeys(keyKind);
        } catch (NoTenantException withoutTenant) {
            // Logged in, but without a tenant: they see nothing, so they write nothing either.
            throw withoutTenant;
        } catch (AccessDeniedException withoutUser) {
            // No logged-in user: schedule, queue, batch run. A batch processes
            // ALL tenants - there is no session tenant here to measure it
            // against.
            if (mode == TenantFilterService.Mode.ALWAYS) {
                throw new ForeignTenantException(
                        "This workflow may only write on behalf of a signed-in user,"
                        + " but no user is signed in.",
                        ForeignTenantException.KEY_WITHOUT_USER);
            }
            return null;
        }
        if (visible.isEmpty()) {
            return null;            // ADMIN - works across tenants
        }
        return visible.get();
    }

    // ---------------------------------------------------------------- INSERT

    private void checkInsert(String sql, Object[] parameters, DataSource source,
                              String column, Set<String> allowedValues) {
        int[] depth = SQLQueryModifier.depthProfile(sql);

        Matcher target = Pattern.compile("\\bINSERT\\s+INTO\\s+(" + TABLE_NAME.pattern() + ")",
                Pattern.CASE_INSENSITIVE).matcher(sql);
        if (!target.find()) {
            throw notCheckable("the target table of the INSERT could not be determined");
        }
        String table = target.group(1);
        if (Boolean.FALSE.equals(tables.hasColumn(source, table, column))) {
            // The table carries no tenant - see the class comment.
            return;
        }

        int openIdx = nextChar(sql, depth, target.end(), '(');
        int closeIdx = openIdx >= 0 ? matchingParen(sql, depth, openIdx) : -1;
        if (closeIdx < 0) {
            throw notCheckable("the INSERT does not name its columns");
        }
        List<String> columns = partsAtLevel(sql, depth, openIdx, closeIdx).stream()
                .map(range -> sql.substring(range[0], range[1]).trim().replace("\"", ""))
                .collect(Collectors.toList());
        int position = -1;
        for (int i = 0; i < columns.size(); i++) {
            if (columns.get(i).equalsIgnoreCase(column)) {
                position = i;
                break;
            }
        }
        if (position < 0) {
            throw new ForeignTenantException(
                    "The INSERT into '" + table + "' does not set the tenant column '" + column
                    + "'. A row without a tenant cannot be assigned to anyone afterwards.",
                    ForeignTenantException.KEY_WITHOUT_TENANT);
        }

        Matcher values = atTopLevel(sql,
                Pattern.compile("\\bVALUES\\b", Pattern.CASE_INSENSITIVE), closeIdx, depth);
        if (values == null) {
            // INSERT ... SELECT: which tenant arrives here is only decided by the database on
            // execution.
            throw notCheckable("an INSERT that takes its rows from a SELECT cannot be verified upfront");
        }
        int of = values.end();
        while (true) {
            int groupOpen = nextChar(sql, depth, of, '(');
            if (groupOpen < 0) break;
            int groupClose = matchingParen(sql, depth, groupOpen);
            if (groupClose < 0) break;
            List<int[]> valueRanges = partsAtLevel(sql, depth, groupOpen, groupClose);
            if (valueRanges.size() != columns.size()) {
                throw notCheckable("the INSERT lists " + columns.size() + " columns but "
                        + valueRanges.size() + " values");
            }
            int[] range = valueRanges.get(position);
            SqlWriteValueParser.Value value = valueFrom(sql, depth, range[0], range[1], parameters);
            checkValue(value, column, table, allowedValues);
            of = groupClose + 1;
        }
    }

    // ---------------------------------------------------------------- UPDATE

    private String checkUpdate(String text, Object[] parameters, DataSource source,
                                String column, Set<String> allowedValues, String original) {
        int[] depth = SQLQueryModifier.depthProfile(text);
        Matcher target = Pattern.compile(
                "\\bUPDATE\\s+(?:ONLY\\s+)?(" + TABLE_NAME.pattern() + ")"
                + "(?:\\s+(?:AS\\s+)?([A-Za-z_][A-Za-z0-9_$]*))?",
                Pattern.CASE_INSENSITIVE).matcher(text);
        if (!target.find()) {
            throw notCheckable("the target table of the UPDATE could not be determined");
        }
        String table = target.group(1);
        String alias = target.group(2);
        if (alias != null && "SET".equalsIgnoreCase(alias)) {
            alias = null;
        }
        if (Boolean.FALSE.equals(tables.hasColumn(source, table, column))) {
            return original;
        }

        // 1) Does the SET move the tenant? The WHERE condition says WHICH rows are hit - not who
        // they belong to afterwards.
        SqlWriteValueParser.Value newTenant = valueInSet(text, depth, column, parameters);
        if (newTenant != null) {
            checkValue(newTenant, column, table, allowedValues);
        }

        // 2) Hit only your own rows.
        return appendCondition(original, alias != null ? alias : table, column, allowedValues);
    }

    // ---------------------------------------------------------------- DELETE

    private String checkDelete(String text, DataSource source, String column,
                                Set<String> allowedValues, String original) {
        Matcher target = Pattern.compile(
                "\\bDELETE\\s+FROM\\s+(?:ONLY\\s+)?(" + TABLE_NAME.pattern() + ")"
                + "(?:\\s+(?:AS\\s+)?([A-Za-z_][A-Za-z0-9_$]*))?",
                Pattern.CASE_INSENSITIVE).matcher(text);
        if (!target.find()) {
            throw notCheckable("the target table of the DELETE could not be determined");
        }
        String table = target.group(1);
        String alias = target.group(2);
        if (alias != null && ("WHERE".equalsIgnoreCase(alias) || "USING".equalsIgnoreCase(alias))) {
            alias = null;
        }
        if (Boolean.FALSE.equals(tables.hasColumn(source, table, column))) {
            return original;
        }
        return appendCondition(original, alias != null ? alias : table, column, allowedValues);
    }

    // ---------------------------------------------------------------- Helpers

    /** The condition that limits an UPDATE or DELETE to your own rows. */
    private String appendCondition(String sql, String qualifier, String column, Set<String> allowedValues) {
        String values = allowedValues.stream()
                .map(w -> "'" + w.replace("'", "''") + "'")
                .collect(Collectors.joining(", "));
        // No tenant with a stored key: hit nothing. The same decision as on
        // reading - "IN (NULL)" instead of an exception.
        String condition = qualifier + "." + column + " IN (" + (values.isEmpty() ? "NULL" : values) + ")";
        log.debug("Tenant condition for the write path: {}", condition);
        return modifier.injectRlsClauses(sql, List.of(condition));
    }

    /**
     * May this tenant be written into? A tenant-bound user may not write a global row - not even
     * when they may read it.
     */
    private void checkValue(SqlWriteValueParser.Value value, String column, String table, Set<String> allowedValues) {
        if (value == null) {
            throw notCheckable("the value of the tenant column '" + column + "' is an expression");
        }
        if (value.explicitNull()) {
            log.warn("Write to '{}' without a tenant refused - a row without a tenant"
                    + " applies to all; visible are {}", table, allowedValues);
            throw new ForeignTenantException(
                    "Writing a row without a tenant into '" + table + "' is not allowed."
                    + " A row with an empty tenant column applies to every tenant, so it can only be"
                    + " maintained by an administrator - not by a user working in tenant "
                    + String.join(", ", allowedValues) + ".",
                    ForeignTenantException.KEY_GLOBAL_ROW);
        }
        if (!allowedValues.contains(value.text().trim())) {
            log.warn("Write to '{}' with tenant {} refused - visible are {}",
                    table, value.text(), allowedValues);
            throw new ForeignTenantException(
                    "Writing to tenant " + value.text() + " is not allowed."
                    + " The signed-in user works in tenant " + String.join(", ", allowedValues) + ".",
                    ForeignTenantException.KEY_FOREIGN_TENANT);
        }
    }

    private ForeignTenantException notCheckable(String reason) {
        return new ForeignTenantException(
                "This statement was rejected because " + reason
                + " - the tenant boundary could not be verified.",
                ForeignTenantException.KEY_NOT_VERIFIABLE);
    }
}
