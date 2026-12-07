package ai.octryx.capisco.moduleapi.messaging;

import java.util.List;

/**
 * One field of a form the host renders for a module: account settings of an inbound adapter or the settings of a
 * workflow node. A {@link Type#SECRET} field stores a variable reference such as {@code ${MAIL_PASSWORD}}, never a value.
 * A {@link Type#WORKSPACE} field is a workspace picker storing the id; a select option written {@code value|label} shows the label.
 */
public record SettingField(String name, String label, Type type, boolean required, List<String> options,
                           String defaultValue, String help) {

    public enum Type { TEXT, MULTILINE, NUMBER, BOOLEAN, SELECT, SECRET, WORKSPACE }

    public SettingField {
        options = options == null ? List.of() : List.copyOf(options);
    }

    public static SettingField text(String name, String label, boolean required) {
        return new SettingField(name, label, Type.TEXT, required, List.of(), null, null);
    }

    public static SettingField secret(String name, String label) {
        return new SettingField(name, label, Type.SECRET, true, List.of(), null, null);
    }

    public static SettingField workspace(String name, String label, boolean required) {
        return new SettingField(name, label, Type.WORKSPACE, required, List.of(), null, null);
    }

    /** A select option that stores {@code value} and shows {@code label}; the host checks only the value. */
    public static String option(String value, String label) {
        return value + "|" + label;
    }

    public static SettingField select(String name, String label, List<String> options, String defaultValue) {
        return new SettingField(name, label, Type.SELECT, true, options, defaultValue, null);
    }
}
