package ai.octryx.capisco.ontology.detect;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Confirms a name-pattern relation by data: which share of a bounded sample of source values exists in the target
 * column. The sample lives only in this method; the caller gets the rate and nothing else.
 */
public class ValueOverlap {

    public static final double CONFIRMING_RATE = 0.9;
    private static final int BATCH = 500;

    private final SourceQueries queries;
    private final int sampleSize;

    public ValueOverlap(SourceQueries queries, int sampleSize) {
        this.queries = queries;
        this.sampleSize = sampleSize;
    }

    /** The share of distinct sampled values found on the target side; null when the source column holds none. */
    public Double rate(SchemaSnapshot.Table source, String sourceColumn, SchemaSnapshot.Table target,
                       String targetColumn) {
        String from = SourceQueries.quote(sourceColumn);
        Set<Object> sample = new LinkedHashSet<>(queries.valuesWithheld("SELECT " + from + " FROM "
                + SourceQueries.quoteTable(source) + " WHERE " + from + " IS NOT NULL LIMIT " + sampleSize));
        if (sample.isEmpty()) return null;
        String to = SourceQueries.quote(targetColumn);
        List<Object> values = new ArrayList<>(sample);
        int found = 0;
        for (int start = 0; start < values.size(); start += BATCH) {
            List<Object> batch = values.subList(start, Math.min(values.size(), start + BATCH));
            String marks = String.join(", ", java.util.Collections.nCopies(batch.size(), "?"));
            found += queries.valuesWithheld("SELECT DISTINCT " + to + " FROM " + SourceQueries.quoteTable(target)
                    + " WHERE " + to + " IN (" + marks + ")", batch.toArray()).size();
        }
        return Math.min(1.0, found / (double) values.size());
    }
}
