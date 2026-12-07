package ai.octryx.capisco.ontology;

import ai.octryx.capisco.ontology.model.ObjectField;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Applies the editor's record fields to a stored type. A known field keeps its key; a field the editor dropped is
 * retired, never removed, so stored values survive; a new field gets a key made from its label.
 */
public final class OntologyFieldEdits {

    private OntologyFieldEdits() {
    }

    public static List<ObjectField> apply(List<ObjectField> stored, List<ObjectField> wanted) {
        Map<String, ObjectField> byKey = new LinkedHashMap<>();
        for (ObjectField w : wanted) if (w.key() != null && !w.key().isBlank()) byKey.put(w.key(), w);
        List<ObjectField> out = new ArrayList<>();
        Set<String> keys = new HashSet<>();
        for (ObjectField kept : stored) {
            keys.add(kept.key());
            ObjectField change = byKey.remove(kept.key());
            out.add(change == null ? (kept.retired() ? kept : kept.retire()) : changed(kept.key(), change, kept.label()));
        }
        for (ObjectField added : wanted) {
            if (added.key() != null && keys.contains(added.key())) continue;
            String label = OntologyDraftEdits.text(added.label(), added.key());
            if (label == null) continue;
            String key = OntologyDraftEdits.free(OntologyNames.slug(OntologyDraftEdits.text(added.key(), label)), keys);
            out.add(changed(key, added, label));
        }
        return out;
    }

    private static ObjectField changed(String key, ObjectField w, String fallbackLabel) {
        return new ObjectField(key, OntologyDraftEdits.text(w.label(), fallbackLabel), w.kind(), w.taxonomy(),
                w.targetType(), w.required() && !w.retired(), w.readers(), w.editors(), w.retired(),
                OntologyDraftEdits.text(w.help(), null));
    }
}
