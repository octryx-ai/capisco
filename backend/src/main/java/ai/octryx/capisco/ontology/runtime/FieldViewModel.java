package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.ontology.model.FieldKind;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.List;

/** What the runtime answers about record fields: the fields of an object with values, and their history. */
public final class FieldViewModel {

    private FieldViewModel() {
    }

    public record Option(String value, String label) { }

    /** A field as the caller may use it; {@code options} list a choice's values, {@code editable} their right to change it. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record FieldInfo(String key, String label, FieldKind kind, String targetType, boolean required, String help,
                            List<Option> options, boolean editable) { }

    /** A value with what to show for it: a choice's label, the title of the object a field points at. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record FieldValue(FieldInfo field, String value, String display) { }

    /** The fields of one object; {@code workflow} is the workflow that saves them, null when none is named. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ObjectFieldsView(String type, String id, List<FieldValue> fields, String workflow) { }

    /** One change as the reader sees it: a choice by its label, an object field by the object's title. */
    public record HistoryEntry(String field, String label, FieldKind kind, String before, String after, String by, Instant at,
                               String source) { }
}
