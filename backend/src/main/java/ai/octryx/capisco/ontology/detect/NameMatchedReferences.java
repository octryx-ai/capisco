package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.ontology.model.Provenance;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * References no foreign key declares, found by column name and confirmed by value overlap of at least 90 percent.
 * With the overlap check switched off they are offered unconfirmed, with a lower score, for the review to decide.
 */
public class NameMatchedReferences {

    private final ValueOverlap overlap;
    private final int maxCandidates;
    private int checked;

    public NameMatchedReferences(ValueOverlap overlap, int maxCandidates) {
        this.overlap = overlap;
        this.maxCandidates = maxCandidates;
    }

    public List<TableReference> find(List<SchemaSnapshot.Table> tables, Map<SchemaSnapshot.Table, String> keys,
                                     List<TableReference> declared) {
        Set<String> taken = new HashSet<>();
        declared.forEach(r -> taken.add(id(r.source(), r.sourceColumn())));
        List<TableReference> out = new ArrayList<>();
        for (SchemaSnapshot.Table source : tables) {
            for (SchemaSnapshot.Column column : source.columns()) {
                if (taken.contains(id(source, column.name())) || column.name().equalsIgnoreCase(keys.get(source))) continue;
                String noun = NamePatterns.referencedNoun(column.name());
                if (noun == null) continue;
                for (Map.Entry<SchemaSnapshot.Table, String> target : keys.entrySet()) {
                    if (target.getKey().equals(source) || !NamePatterns.names(noun, target.getKey().name())) continue;
                    TableReference found = confirm(source, column.name(), target.getKey(), target.getValue());
                    if (found != null) {
                        out.add(found);
                        break;
                    }
                }
            }
        }
        return out;
    }

    private TableReference confirm(SchemaSnapshot.Table source, String column, SchemaSnapshot.Table target,
                                   String targetColumn) {
        if (overlap == null) {
            return new TableReference(source, column, target, targetColumn,
                    new Provenance(List.of("name-pattern", "overlap-not-checked"), 0.4, null, null, null));
        }
        if (checked++ >= maxCandidates) return null;
        Double rate;
        try {
            rate = overlap.rate(source, column, target, targetColumn);
        } catch (java.util.concurrent.CancellationException cancelled) {
            throw cancelled;
        } catch (RuntimeException incomparable) {
            return null;
        }
        if (rate == null || rate < ValueOverlap.CONFIRMING_RATE) return null;
        double rounded = Math.round(rate * 1000) / 1000.0;
        return new TableReference(source, column, target, targetColumn,
                new Provenance(List.of("name-pattern", "value-overlap"), 0.5 + rounded / 2, rounded, null, null));
    }

    private static String id(SchemaSnapshot.Table table, String column) {
        return table.ref().toLowerCase(Locale.ROOT) + "|" + column.toLowerCase(Locale.ROOT);
    }
}
