package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.OntologyModel;
import ai.octryx.capisco.ontology.model.SuggestionStatus;

import java.util.LinkedHashMap;
import java.util.Map;

/** A version as the review editor shows it: its facts, element counts and, when asked for, the model itself. */
final class OntologyVersionView {

    private OntologyVersionView() {
    }

    static Map<String, Object> of(OntologyVersion version, boolean withModel) {
        OntologyModel model = OntologyJson.read(version.getModel());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("versionNumber", version.getVersionNumber());
        out.put("state", version.getState());
        out.put("createdAt", version.getCreatedAt());
        out.put("createdBy", version.getCreatedBy());
        out.put("updatedAt", version.getUpdatedAt());
        out.put("publishedAt", version.getPublishedAt());
        out.put("publishedBy", version.getPublishedBy());
        out.put("acceptedTypes", model.accepted().objectTypes().size());
        out.put("acceptedRelations", model.accepted().relations().size());
        out.put("acceptedTimeEvents", model.accepted().timeEvents().size());
        out.put("acceptedTaxonomies", model.accepted().taxonomies().size());
        out.put("openSuggestions", model.objectTypes().stream().filter(t -> t.status() == SuggestionStatus.SUGGESTED).count()
                + model.relations().stream().filter(r -> r.status() == SuggestionStatus.SUGGESTED).count()
                + model.timeEvents().stream().filter(e -> e.status() == SuggestionStatus.SUGGESTED).count()
                + model.taxonomies().stream().filter(t -> t.status() == SuggestionStatus.SUGGESTED).count()
                + model.specializations().stream().filter(s -> s.status() == SuggestionStatus.SUGGESTED).count());
        if (withModel) out.put("model", model);
        return out;
    }
}
