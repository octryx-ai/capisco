package ai.octryx.capisco.datamanagement.modelling;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * One step of a plan: what it does, what it costs, and what it cannot undo. A step may hold several
 * statements that belong together.
 */
public record ChangeStep(int ordinal, String action, String objectKey, String description,
                         List<String> statements, String classification, long approxRows,
                         long bytes, List<String> warnings, boolean destructive,
                         String confirmBy) {

    public static final String CREATE_TABLE = "CREATE_TABLE";
    public static final String ADD_COLUMN = "ADD_COLUMN";
    public static final String ALTER_COLUMN = "ALTER_COLUMN";
    public static final String DROP_COLUMN = "DROP_COLUMN";
    public static final String CREATE_INDEX = "CREATE_INDEX";
    public static final String DROP_INDEX = "DROP_INDEX";
    public static final String ADD_CONSTRAINT = "ADD_CONSTRAINT";
    public static final String DROP_CONSTRAINT = "DROP_CONSTRAINT";
    public static final String CREATE_FUNCTION = "CREATE_FUNCTION";
    public static final String DROP_FUNCTION = "DROP_FUNCTION";
    public static final String CREATE_TRIGGER = "CREATE_TRIGGER";
    public static final String DROP_TRIGGER = "DROP_TRIGGER";
    public static final String CREATE_PARTITION = "CREATE_PARTITION";
    public static final String CREATE_SEQUENCE = "CREATE_SEQUENCE";
    public static final String DROP_SEQUENCE = "DROP_SEQUENCE";
    public static final String OWN_SEQUENCE = "OWN_SEQUENCE";
    public static final String DETACH_PARTITION = "DETACH_PARTITION";
    public static final String CREATE_TYPE = "CREATE_TYPE";
    public static final String ALTER_TYPE = "ALTER_TYPE";
    public static final String DROP_TYPE = "DROP_TYPE";
    public static final String DROP_TABLE = "DROP_TABLE";
    /** Something the modeller understood but will not do. See {@link SchemaDiff}. */
    public static final String REFUSED = "REFUSED";

    /** A builder, because a step has more optional parts than a constructor call reads well with. */
    public static final class Builder {
        private String action;
        private String objectKey;
        private String description;
        private final List<String> statements = new ArrayList<>();
        private String classification = StepClassifier.INSTANT;
        private long approxRows = -1;
        private long bytes = -1;
        private final List<String> warnings = new ArrayList<>();
        private boolean destructive;
        private String confirmBy;

        public Builder(String action, String objectKey, String description) {
            this.action = action;
            this.objectKey = objectKey;
            this.description = description;
        }

        public Builder sql(String statement) {
            statements.add(statement);
            return this;
        }

        public Builder classification(String value) {
            this.classification = value;
            return this;
        }

        /** What it has been classified as so far - a later change may raise it. */
        public String classification() {
            return classification;
        }

        public Builder cost(long rows, long size) {
            this.approxRows = rows;
            this.bytes = size;
            return this;
        }

        public Builder warn(String warning) {
            warnings.add(warning);
            return this;
        }

        /** Marks a step that destroys data, and names what must be typed to run it. */
        public Builder destructive(String objectName) {
            this.destructive = true;
            this.confirmBy = objectName;
            return this;
        }

        public ChangeStep at(int ordinal) {
            return new ChangeStep(ordinal, action, objectKey, description,
                    List.copyOf(statements), classification, approxRows, bytes,
                    List.copyOf(warnings), destructive, confirmBy);
        }
    }

    /** What a screen shows without having to know the record's shape. */
    public Map<String, Object> asMap() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("ordinal", ordinal);
        out.put("action", action);
        out.put("object", objectKey);
        out.put("description", description);
        out.put("statements", statements);
        out.put("classification", classification);
        out.put("cost", StepClassifier.reading(classification, approxRows, bytes));
        // Never a zero where the truth is "not known": a nought reads as "free".
        out.put("approxRows", approxRows < 0 ? null : approxRows);
        out.put("bytes", bytes < 0 ? null : bytes);
        out.put("warnings", warnings);
        out.put("destructive", destructive);
        out.put("confirmBy", confirmBy);
        return out;
    }
}
