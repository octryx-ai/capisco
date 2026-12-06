package ai.octryx.capisco.ontology.model;

import com.fasterxml.jackson.annotation.JsonInclude;

/** A button on the object page of a type: it runs the named workflow of the ontology's workspace with the object. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ObjectAction(String key, String label, String workflow, String icon) {
}
