package ai.octryx.capisco.appbuilder.chart.sql;

import ai.octryx.capisco.appbuilder.chart.spec.ChartSpec;
import ai.octryx.capisco.datamanagement.dataset.semantics.Condition;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;
import ai.octryx.capisco.datamanagement.dataset.semantics.FieldType;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetFieldCoercion;
import ai.octryx.capisco.datamanagement.dataset.semantics.PersonalFieldException;

import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;

import static ai.octryx.capisco.appbuilder.chart.sql.ChartPlanner.CROSS_FILTER_KEY;
import static ai.octryx.capisco.appbuilder.chart.sql.ChartPlanner.MAX_CROSS_FILTERS;
import static ai.octryx.capisco.appbuilder.chart.sql.ChartPlanner.refused;

/** Plans the filters, cross-filters and time range of a chart from its spec and the page values. */
final class ChartFilterPlanner {

    static final int MAX_LIST = 1000;

    private ChartFilterPlanner() {
    }

    static List<Condition> filters(List<ChartSpec.FilterSpec> specs, DatasetSemantics ds, Map<String, Object> page,
                                           ZoneId zone, boolean check) {
        if (specs == null) {
            return List.of();
        }
        if (specs.size() > 30) {
            throw refused("at most 30 filters");
        }
        List<Condition> out = new ArrayList<>();
        for (ChartSpec.FilterSpec f : specs) {
            Condition c = filter(f, ds, page, zone, check);
            if (c != null) {
                c.check(ds::field);
                out.add(c);
            }
        }
        return List.copyOf(out);
    }

    /** One filter; null when it takes a page value that was not sent (and is not required). */
    static Condition filter(ChartSpec.FilterSpec f, DatasetSemantics ds, Map<String, Object> page, ZoneId zone,
                            boolean check) {
        DatasetSemantics.Field field = ds.require(f.column());
        String op = f.op() == null ? "=" : f.op().trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
        if (op.equals("is null") || op.equals("is not null")) {
            return new Condition.IsNull(field.name(), op.equals("is not null"));
        }
        List<Object> given;
        if (f.param() != null) {
            if (f.value() != null || f.values() != null) {
                throw refused("filter on '" + field.name() + "': either a value or a param");
            }
            Object v = page.get(f.param());
            given = new ArrayList<>();
            if (v instanceof Collection<?> c) given.addAll(c); else if (v != null) given.add(v);
            given.removeIf(e -> e == null || e instanceof String s && s.isBlank());
            if (given.isEmpty()) {
                if (Boolean.TRUE.equals(f.required()) && !check) {
                    throw refused("the page value '" + f.param() + "' is required");
                }
                return null;
            }
        } else {
            given = f.values() != null ? new ArrayList<>(f.values()) : f.value() != null ? List.of(f.value()) : List.of();
        }
        if (given.size() > MAX_LIST) {
            throw refused("at most " + MAX_LIST + " values per filter");
        }
        List<Object> typed = new ArrayList<>();
        for (Object v : given) {
            typed.add(DatasetFieldCoercion.coerce(field.type(), v, zone));
        }
        return switch (op) {
            case "in", "not in" -> new Condition.In(field.name(), op.equals("not in"), List.copyOf(typed));
            case "between" -> {
                if (typed.size() != 2) {
                    throw refused("between takes two values");
                }
                yield new Condition.Between(field.name(), typed.get(0), typed.get(1));
            }
            case "=", "!=", ">", ">=", "<", "<=", "like" -> {
                if (typed.size() != 1) {
                    if (f.param() != null && (op.equals("=") || op.equals("!="))) {
                        // a multi-select page filter on an = filter: the values as a list
                        yield new Condition.In(field.name(), op.equals("!="), List.copyOf(typed));
                    }
                    throw refused("'" + op + "' on '" + field.name() + "' takes one value");
                }
                yield new Condition.Compare(field.name(), op, typed.get(0));
            }
            default -> throw refused("unknown filter operator '" + f.op() + "'");
        };
    }

    record CrossFilters(List<Condition> conditions, ChartPlan.Range range, ChartPlan.CrossFilter report) {
    }
    /**
     * Applies the page values {@code cf.<field>} to a chart with {@code crossFilter: true}; unknown fields are ignored
     * and reported, personal fields refused. A time value replaces the chart's own range or bounds another time field.
     */
    static CrossFilters crossFilters(DatasetSemantics ds, Map<String, Object> page, Instant now, ZoneId zone,
                                             ChartPlan.Range range) {
        List<Condition> out = new ArrayList<>();
        List<String> applied = new ArrayList<>();
        List<String> ignored = new ArrayList<>();
        ChartPlan.Range replaced = null;
        int seen = 0;
        for (Map.Entry<String, Object> e : page.entrySet()) {
            Matcher m = CROSS_FILTER_KEY.matcher(e.getKey());
            if (!m.matches()) {
                continue;
            }
            if (++seen > MAX_CROSS_FILTERS) {
                throw refused("at most " + MAX_CROSS_FILTERS + " cross-filters");
            }
            String name = m.group(1);
            List<Object> given = new ArrayList<>();
            if (e.getValue() instanceof Collection<?> c) given.addAll(c); else if (e.getValue() != null) given.add(e.getValue());
            given.removeIf(v -> v == null || v instanceof String s && s.isBlank());
            if (given.isEmpty()) {
                continue;
            }
            DatasetSemantics.Field f = ds.field(name);
            if (f == null) {
                ignored.add(name);
                continue;
            }
            if (f.personal()) {
                throw new PersonalFieldException(f, "The chart was refused: the personal field '" + name
                        + "' cannot be a cross-filter - it can only be counted.");
            }
            if (given.size() > MAX_LIST) {
                throw refused("at most " + MAX_LIST + " values per cross-filter");
            }
            if (f.type() == FieldType.TIME) {
                if (given.size() != 1 || !(given.get(0) instanceof String text)) {
                    throw refused("the cross-filter on the time field '" + name + "' takes a time range text");
                }
                TimeWindow w;
                try {
                    w = TimeWindow.parse(text, now, zone);
                } catch (IllegalArgumentException bad) {
                    throw refused("cross-filter '" + name + "': " + bad.getMessage());
                }
                if (range != null && range.field().equals(f)) {
                    replaced = new ChartPlan.Range(f, w);
                } else {
                    out.add(new Condition.Compare(f.name(), ">=", w.from()));
                    out.add(new Condition.Compare(f.name(), "<", w.to()));
                }
            } else {
                List<Object> typed = new ArrayList<>();
                for (Object v : given) {
                    typed.add(DatasetFieldCoercion.coerce(f.type(), v, zone));
                }
                out.add(typed.size() == 1 ? new Condition.Compare(f.name(), "=", typed.get(0))
                        : new Condition.In(f.name(), false, List.copyOf(typed)));
            }
            applied.add(name);
        }
        out.forEach(c -> c.check(ds::field));
        return new CrossFilters(List.copyOf(out), replaced,
                new ChartPlan.CrossFilter(List.copyOf(applied), List.copyOf(ignored)));
    }

    static ChartPlan.Range range(ChartSpec.TimeSpec t, DatasetSemantics ds, ChartPlan.X x, Map<String, Object> page,
                                         Instant now, ZoneId zone) {
        if (t == null) {
            return null;
        }
        String column = t.column() != null ? t.column() : x != null && x.time() ? x.field().name() : ds.defaultTimeColumn();
        if (column == null) {
            throw refused("the time range needs a time field (time.column, a time x or the dataset's default time field)");
        }
        DatasetSemantics.Field f = ds.require(column);
        if (f.type() != FieldType.TIME) {
            throw refused("the time range needs a time field, '" + column + "' is " + f.type().wire());
        }
        if (f.personal()) {
            throw new PersonalFieldException(f, "The chart was refused: the personal field '" + column
                    + "' cannot carry the time range.");
        }
        String text = t.range();
        if (t.param() != null) {
            Object v = page.get(t.param());
            if (v != null && !(v instanceof String)) {
                throw refused("the page value '" + t.param() + "' must be a time range text");
            }
            if (v != null && !((String) v).isBlank()) {
                text = (String) v;
            }
        }
        if (text == null || text.isBlank()) {
            return null;
        }
        return new ChartPlan.Range(f, TimeWindow.parse(text, now, zone));
    }
}
