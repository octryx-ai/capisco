package ai.octryx.capisco.messaging;

import ai.octryx.capisco.i18n.LabelTexts;
import ai.octryx.capisco.moduleapi.messaging.SettingField;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The wire form of a module form field, with its label and help in the reader's language. */
public final class SettingFieldViews {

    private SettingFieldViews() {
    }

    public static List<Map<String, Object>> of(List<SettingField> fields, LabelTexts texts) {
        return fields.stream().map(f -> {
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("name", f.name());
            out.put("label", texts.resolve(f.label()));
            out.put("type", f.type().name());
            out.put("required", f.required());
            out.put("options", f.options());
            out.put("defaultValue", f.defaultValue());
            out.put("help", f.help() == null ? null : texts.resolve(f.help()));
            return out;
        }).toList();
    }
}
