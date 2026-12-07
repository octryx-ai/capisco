package ai.octryx.capisco.moduleapi.admin;

import ai.octryx.capisco.moduleapi.messaging.SettingField;

import java.util.List;

/**
 * A button of a section: a row action works on one record, {@code inputs} are asked before it runs and
 * {@code confirm} is a question shown first. The action {@link #RETURN} receives a browser coming back from an
 * external authorisation page at {@code /system/messaging/return/<section id>}.
 */
public record AdminAction(String id, String label, boolean row, List<SettingField> inputs, String confirm) {

    public static final String RETURN = "return";

    public AdminAction {
        inputs = inputs == null ? List.of() : List.copyOf(inputs);
    }

    public static AdminAction row(String id, String label) {
        return new AdminAction(id, label, true, List.of(), null);
    }
}
