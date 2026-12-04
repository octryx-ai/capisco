package ai.octryx.capisco.appbuilder.chart.post;

import ai.octryx.capisco.appbuilder.chart.sql.ChartPlan;
import ai.octryx.capisco.appbuilder.chart.sql.Offset;
import ai.octryx.capisco.datamanagement.dataset.semantics.DatasetSemantics;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Describes the columns and the time range of a chart answer. */
final class ChartResultShape {

    private ChartResultShape() {
    }

    static List<ChartResult.Column> columns(ChartPlan p) {
        List<ChartResult.Column> out = new ArrayList<>();
        if (p.x() != null) {
            DatasetSemantics.Field f = p.x().field();
            out.add(new ChartResult.Column(f.name(), "x", p.x().time() ? "time" : f.type().wire(),
                    p.x().time() ? p.x().grain().wire : null, f.label(), f.format(), null, null, null));
        }
        for (DatasetSemantics.Field g : p.groupBy()) {
            out.add(new ChartResult.Column(g.name(), "group", g.type().wire(), null, g.label(), g.format(), null, null, null));
        }
        for (ChartPlan.Metric m : p.metrics()) {
            out.add(new ChartResult.Column(m.id(), "metric", "number", null, m.label(), m.format(), null, null, null));
            if (p.comparison() != null) {
                for (Offset o : p.comparison().offsets()) {
                    String output = p.comparison().output().name().toLowerCase(Locale.ROOT);
                    String format = p.comparison().output() == ChartPlan.Output.PERCENT ? "percent"
                            : p.comparison().output() == ChartPlan.Output.RATIO ? "decimal:2" : m.format();
                    out.add(new ChartResult.Column(ChartPostProcessor.compareName(m, o, p.comparison().output()), "compare", "number", null,
                            m.label(), format, m.id(), o.text(), output));
                }
            }
            if (p.band() != null) {
                out.add(new ChartResult.Column(m.id() + "__band_lo", "bandLow", "number", null, m.label(), m.format(), m.id(), null, null));
                out.add(new ChartResult.Column(m.id() + "__band_hi", "bandHigh", "number", null, m.label(), m.format(), m.id(), null, null));
            }
            if (p.contribution() != null) {
                out.add(new ChartResult.Column(m.id() + "__share", "share", "number", null, m.label(), "percent", m.id(), null, null));
            }
        }
        return out;
    }

    static ChartResult.Range range(ChartPlan p) {
        if (p.range() == null) {
            return null;
        }
        return new ChartResult.Range(ChartPostProcessor.LOCAL.format(p.range().window().from().atZone(p.zone())),
                ChartPostProcessor.LOCAL.format(p.range().window().to().atZone(p.zone())), p.sqlZone() == null ? "UTC" : p.sqlZone());
    }
}
