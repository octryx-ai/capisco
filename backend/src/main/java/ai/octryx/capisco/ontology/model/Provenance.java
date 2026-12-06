package ai.octryx.capisco.ontology.model;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

/**
 * Why an element was suggested and who decided on it. The match rate is the share of sampled values found on the
 * other side; the sampled values themselves are never stored.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record Provenance(List<String> signals, double score, Double matchRate, String confirmedBy, String confirmedAt) {

    public Provenance {
        signals = signals == null ? List.of() : List.copyOf(signals);
    }

    public static Provenance manual(String user, String at) {
        return new Provenance(List.of("manual"), 1.0, null, user, at);
    }

    public Provenance decidedBy(String user, String at) {
        return new Provenance(signals, score, matchRate, user, at);
    }

    /** The detection's fresh signals and score, keeping who decided. */
    public Provenance refreshedFrom(Provenance detected) {
        return new Provenance(detected.signals(), detected.score(), detected.matchRate(), confirmedBy, confirmedAt);
    }
}
