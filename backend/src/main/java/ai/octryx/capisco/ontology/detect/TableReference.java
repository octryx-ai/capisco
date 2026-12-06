package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.ontology.model.Provenance;

/** A column of one table pointing at a column of another, declared as a foreign key or matched by name and data. */
public record TableReference(SchemaSnapshot.Table source, String sourceColumn, SchemaSnapshot.Table target,
                             String targetColumn, Provenance provenance) {
}
