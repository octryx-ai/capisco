package ai.octryx.capisco.messaging.inbound;

import ai.octryx.capisco.moduleapi.messaging.SettingField;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class SettingValidationTest {

    private final List<SettingField> fields = List.of(
            new SettingField("profile", "Profile", SettingField.Type.SELECT, true,
                    List.of(SettingField.option("smtp-1", "Office relay"), "plain"), null, null),
            SettingField.workspace("workspaceId", "Workspace", true));

    @Test
    void labelledOptionsStoreTheirValue() {
        assertThat(InboundAccounts.validated(fields, Map.of("profile", "smtp-1", "workspaceId", "4")))
                .containsEntry("profile", "smtp-1").containsEntry("workspaceId", "4");
        assertThat(InboundAccounts.validated(fields, Map.of("profile", "plain", "workspaceId", "4"))).containsEntry("profile", "plain");
    }

    @Test
    void aLabelOrAWorkspaceNameIsRefused() {
        assertThatThrownBy(() -> InboundAccounts.validated(fields, Map.of("profile", "Office relay", "workspaceId", "4")))
                .hasMessageContaining("not an allowed value");
        assertThatThrownBy(() -> InboundAccounts.validated(fields, Map.of("profile", "smtp-1", "workspaceId", "Support")))
                .hasMessageContaining("must be a workspace");
    }
}
