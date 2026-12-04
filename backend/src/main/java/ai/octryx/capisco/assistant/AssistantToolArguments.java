package ai.octryx.capisco.assistant;

import com.fasterxml.jackson.databind.JsonNode;

/** Enforces the declared tool contract before dispatch; Jackson coercion is not authorization or validation. */
final class AssistantToolArguments {
    static void validate(JsonNode schema, JsonNode value) {
        String type=schema.path("type").asText();
        boolean valid=switch(type) {
            case "object" -> value.isObject();
            case "array" -> value.isArray();
            case "integer" -> value.isIntegralNumber() && value.canConvertToLong();
            case "number" -> value.isNumber();
            case "string" -> value.isTextual();
            case "boolean" -> value.isBoolean();
            case "" -> true;
            default -> false;
        };
        if(!valid) reject();
        if(schema.has("enum")) {
            boolean matches=false;for(var allowed:schema.path("enum"))if(allowed.equals(value))matches=true;
            if(!matches)reject();
        }
        if(value.isNumber()) {
            if(schema.has("minimum") && value.decimalValue().compareTo(schema.path("minimum").decimalValue())<0)reject();
            if(schema.has("maximum") && value.decimalValue().compareTo(schema.path("maximum").decimalValue())>0)reject();
        }
        if(value.isTextual() && schema.has("maxLength") && value.asText().length()>schema.path("maxLength").asInt())reject();
        if(value.isObject()) {
            for(var required:schema.path("required"))if(!value.has(required.asText()))reject();
            var properties=schema.path("properties");
            for(var it=value.fieldNames();it.hasNext();) {
                String key=it.next();
                if(properties.has(key))validate(properties.path(key),value.path(key));
                else if(schema.has("additionalProperties") && !schema.path("additionalProperties").asBoolean())reject();
            }
        }
        if(value.isArray()) {
            if(schema.has("minItems") && value.size()<schema.path("minItems").asInt())reject();
            if(schema.has("maxItems") && value.size()>schema.path("maxItems").asInt())reject();
            if(schema.has("items"))for(var child:value)validate(schema.path("items"),child);
        }
    }
    private static void reject(){throw new IllegalArgumentException("assistant.invalidArguments");}
}
