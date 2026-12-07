package ai.octryx.capisco.ontology.fields;

import ai.octryx.capisco.ontology.model.Concept;
import ai.octryx.capisco.ontology.model.ObjectField;
import ai.octryx.capisco.ontology.model.Taxonomy;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.Locale;
import java.util.Optional;

/** Checks a value against its field's kind and brings it into the one form that is stored and compared. */
public final class FieldValues {

    static final int MAX_TEXT = 4000;

    /** A checked value; all parts are null when the field is empty. */
    public record Canonical(String text, BigDecimal number, LocalDate date) {
        public static final Canonical EMPTY = new Canonical(null, null, null);

        public boolean empty() {
            return text == null;
        }
    }

    /** What a check needs to know beyond the value: taxonomies, objects and users. */
    public interface Lookups {
        Optional<Taxonomy> taxonomy(String key);

        boolean objectExists(String type, String id);

        boolean userExists(String username);
    }

    private FieldValues() {
    }

    public static Canonical canonical(ObjectField field, Object raw, Lookups lookups) {
        String text = raw == null ? "" : String.valueOf(raw).strip();
        if (text.isEmpty()) {
            if (field.required()) throw new FieldValueException(field.key(), field.label() + " is required.");
            return Canonical.EMPTY;
        }
        if (text.length() > MAX_TEXT) {
            throw new FieldValueException(field.key(), field.label() + " is longer than " + MAX_TEXT + " characters.");
        }
        return switch (field.kind()) {
            case TEXT -> new Canonical(text, null, null);
            case NUMBER -> number(field, text);
            case DATE -> date(field, text);
            case FLAG -> flag(field, text);
            case CHOICE -> choice(field, text, lookups);
            case OBJECT -> {
                if (!lookups.objectExists(field.targetType(), text)) {
                    throw new FieldValueException(field.key(), field.label() + ": no object '" + text + "' you may see.");
                }
                yield new Canonical(text, null, null);
            }
            case USER -> {
                if (!lookups.userExists(text)) throw new FieldValueException(field.key(), field.label() + ": no user '" + text + "'.");
                yield new Canonical(text, null, null);
            }
        };
    }

    private static Canonical number(ObjectField field, String text) {
        try {
            BigDecimal n = new BigDecimal(text.replace("'", "").replace("_", ""));
            BigDecimal plain = n.stripTrailingZeros();
            if (plain.scale() < 0) plain = plain.setScale(0);
            return new Canonical(plain.toPlainString(), plain, null);
        } catch (NumberFormatException e) {
            throw new FieldValueException(field.key(), field.label() + ": '" + text + "' is not a number.");
        }
    }

    private static Canonical date(ObjectField field, String text) {
        try {
            LocalDate d = LocalDate.parse(text.length() > 10 && text.charAt(10) == 'T' ? text.substring(0, 10) : text);
            return new Canonical(d.toString(), null, d);
        } catch (DateTimeParseException e) {
            throw new FieldValueException(field.key(), field.label() + ": '" + text + "' is not a date (YYYY-MM-DD).");
        }
    }

    private static Canonical flag(ObjectField field, String text) {
        return switch (text.toLowerCase(Locale.ROOT)) {
            case "true", "yes", "1", "on" -> new Canonical("true", null, null);
            case "false", "no", "0", "off" -> new Canonical("false", null, null);
            default -> throw new FieldValueException(field.key(), field.label() + ": '" + text + "' is neither yes nor no.");
        };
    }

    private static Canonical choice(ObjectField field, String text, Lookups lookups) {
        Taxonomy taxonomy = lookups.taxonomy(field.taxonomy()).orElseThrow(() ->
                new FieldValueException(field.key(), field.label() + ": its list of values is not available."));
        Concept concept = taxonomy.conceptFor(text).orElseThrow(() ->
                new FieldValueException(field.key(), field.label() + ": '" + text + "' is not one of its values."));
        return new Canonical(concept.code(), null, null);
    }
}
