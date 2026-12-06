package ai.octryx.capisco.moduleapi.messaging;

import java.util.List;

/**
 * One field of a form the host renders for a module: account settings of an inbound adapter or the settings of a
 * workflow node. A {@link Type#SECRET} field stores a variable reference such as {@code ${MAIL_PASSWORD}}, never a value.
 */
public record SettingField(String name, String label, Type type, boolean required, List<String> options,
                           String defaultValue, String help) {

    public enum Type { TEXT, MULTILINE, NUMBER, BOOLEAN, SELECT, SECRET }

    public SettingField {
        options = options == null ? List.of() : List.copyOf(options);
    }

    public static SettingField text(String name, String label, boolean required) {
        return new SettingField(name, label, Type.TEXT, required, List.of(), null, null);
    }

    public static SettingField secret(String name, String label) {
        return new SettingField(name, label, Type.SECRET, true, List.of(), null, null);
    }

    public static SettingField select(String name, String label, List<String> options, String defaultValue) {
        return new SettingField(name, label, Type.SELECT, true, options, defaultValue, null);
    }
}
