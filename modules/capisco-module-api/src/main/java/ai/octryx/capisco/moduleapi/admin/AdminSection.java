package ai.octryx.capisco.moduleapi.admin;

import ai.octryx.capisco.moduleapi.messaging.SettingField;

import java.util.List;
import java.util.Map;

/**
 * One screen a module adds: a list of records with a form, buttons and read-only diagnostics. The host renders it
 * from this description, validates form values against {@link #fields()} and checks the audience before every call.
 */
public interface AdminSection {

    /** Stable id, e.g. {@code mail.smtp-profiles}: lowercase words joined by dots or dashes. */
    String id();

    /** The tab the section appears under, e.g. "Mail"; an i18n key or English text. */
    String group();

    String label();

    String description();

    /** ADMIN sections are for administrators; SELF sections appear on every user's profile for their own records. */
    default Audience audience() {
        return Audience.ADMIN;
    }

    /** The record form; empty for a read-only section. */
    List<SettingField> fields();

    List<AdminColumn> columns();

    default List<AdminAction> actions() {
        return List.of();
    }

    /** The records the caller may see, at most a few hundred. */
    List<AdminRow> rows(AdminCaller caller);

    /** Creates ({@code id} null) or changes a record with validated values; returns its id. */
    default String save(AdminCaller caller, String id, Map<String, String> values) {
        throw new UnsupportedOperationException("This section is read-only");
    }

    default void delete(AdminCaller caller, String id) {
        throw new UnsupportedOperationException("This section is read-only");
    }

    /** Runs a button; {@code id} is the record for row actions and null for section actions. */
    default ActionResult run(AdminCaller caller, String action, String id, Map<String, String> input) {
        throw new UnsupportedOperationException("Unknown action " + action);
    }

    enum Audience { ADMIN, SELF }

    /** A list column: the row cell key and its heading. */
    record AdminColumn(String key, String label) {
    }

    /**
     * One record: {@code cells} for the list, {@code values} for the form (secrets as variable references) and the
     * ids of the row actions offered for it.
     */
    record AdminRow(String id, Map<String, Object> cells, Map<String, String> values, List<String> actions) {

        public AdminRow {
            cells = cells == null ? Map.of() : cells;
            values = values == null ? Map.of() : values;
            actions = actions == null ? List.of() : List.copyOf(actions);
        }
    }
}
