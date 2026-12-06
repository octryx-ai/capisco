package ai.octryx.capisco.workspace.ownership;

import java.util.Arrays;
import java.util.Optional;

/**
 * The built objects that have an owner: a workspace or Global. A new kind is one more constant here; ownable kinds
 * also need a {@code workspace_id} column on their table.
 */
public enum OwnedKind {
    WORKFLOW("workflows", "Workflow", "id", true),
    DATASET("datasets", "Dataset", "id", true),
    MAPPING_LIST("mapping_lists", "Mapping list", "id", true),
    ONTOLOGY("ontologies", "Ontology", "id", true),
    DATA_SOURCE("datasources", "Data source", "id", false),
    SERVICE_CONNECTION("service_connection", "Service connection", "id", false),
    CONNECTOR("connector_definition", "Connector", "target_ref", false),
    VARIABLE("environment_variable", "Variable", "id", false);

    private final String table;
    private final String label;
    private final String keyColumn;
    private final boolean ownable;

    OwnedKind(String table, String label, String keyColumn, boolean ownable) {
        this.table = table;
        this.label = label;
        this.keyColumn = keyColumn;
        this.ownable = ownable;
    }

    public String table() { return table; }
    public String label() { return label; }
    /** Column that identifies a row: the numeric id, or the target name for connectors. */
    public String keyColumn() { return keyColumn; }
    /** True when objects of this kind may belong to one workspace; the others are always Global in phase 1. */
    public boolean ownable() { return ownable; }

    /** False for kinds whose owner is set when they are made (an ontology belongs to its workspace from the start). */
    public boolean placedByUsage() { return this != ONTOLOGY; }

    public static Optional<OwnedKind> parse(String value) {
        if (value == null) return Optional.empty();
        String wanted = value.trim().replace('-', '_').toUpperCase(java.util.Locale.ROOT);
        return Arrays.stream(values()).filter(k -> k.name().equals(wanted)).findFirst();
    }
}
