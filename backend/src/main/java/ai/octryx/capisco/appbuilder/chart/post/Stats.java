package ai.octryx.capisco.appbuilder.chart.post;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/** The few statistics the post-processing needs, over the non-null values only. */
final class Stats {

    private Stats() {
    }

    /** A number as double; null for null, a non-number (a masked text) and NaN/Infinity. */
    static Double number(Object v) {
        double d;
        if (v instanceof BigDecimal b) d = b.doubleValue();
        else if (v instanceof BigInteger b) d = b.doubleValue();
        else if (v instanceof Number n) d = n.doubleValue();
        else return null;
        return Double.isFinite(d) ? d : null;
    }

    /** A computed value for the answer: null instead of NaN/Infinity. */
    static Double finite(double d) {
        return Double.isFinite(d) ? d : null;
    }

    static Double sum(List<Double> values) {
        List<Double> v = present(values);
        return v.isEmpty() ? null : v.stream().mapToDouble(Double::doubleValue).sum();
    }

    static Double mean(List<Double> values) {
        List<Double> v = present(values);
        return v.isEmpty() ? null : v.stream().mapToDouble(Double::doubleValue).average().orElse(Double.NaN);
    }

    /** Sample standard deviation; null with fewer than two values. */
    static Double std(List<Double> values) {
        List<Double> v = present(values);
        if (v.size() < 2) {
            return null;
        }
        double mean = v.stream().mapToDouble(Double::doubleValue).average().orElse(0);
        double ss = v.stream().mapToDouble(x -> (x - mean) * (x - mean)).sum();
        return finite(Math.sqrt(ss / (v.size() - 1)));
    }

    static Double min(List<Double> values) {
        List<Double> v = present(values);
        return v.isEmpty() ? null : Collections.min(v);
    }

    static Double max(List<Double> values) {
        List<Double> v = present(values);
        return v.isEmpty() ? null : Collections.max(v);
    }

    /** Linear interpolation between the closest ranks (the common "type 7", as numpy and pandas default). */
    static Double quantile(List<Double> values, double q) {
        List<Double> v = present(values);
        if (v.isEmpty()) {
            return null;
        }
        Collections.sort(v);
        double h = (v.size() - 1) * q;
        int lo = (int) Math.floor(h);
        int hi = Math.min(lo + 1, v.size() - 1);
        return v.get(lo) + (h - lo) * (v.get(hi) - v.get(lo));
    }

    private static List<Double> present(List<Double> values) {
        List<Double> out = new ArrayList<>(values.size());
        for (Double d : values) {
            if (d != null) out.add(d);
        }
        return out;
    }
}
