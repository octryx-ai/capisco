package ai.octryx.capisco.messaging;

import ai.octryx.capisco.messaging.inbound.InboundAccount;
import ai.octryx.capisco.messaging.inbound.InboundAccountRepository;
import ai.octryx.capisco.moduleapi.inbound.AccountSummary;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** A module lists the accounts of its own adapter type with their scope, e.g. to check a routing target. */
@SpringJUnitConfig(MessagingHostAccountsTest.Config.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class MessagingHostAccountsTest {

    @Import({MessagingStoreConfig.class, PlatformMessagingHost.class})
    static class Config {
    }

    @Autowired PlatformMessagingHost host;
    @Autowired InboundAccountRepository accounts;

    @Test
    @DisplayName("Only accounts of the asked adapter type, with tenant, workspace and enabled flag; never settings")
    void listsOwnAdapterType() {
        long mail = save("imap", "Support", 1L, 10L, true);
        long other = save("imap", "Sales", 2L, 20L, false);
        save("chat", "Chat", 1L, 10L, true);

        List<AccountSummary> found = host.inboundAccounts("imap");
        assertEquals(List.of(new AccountSummary(mail, "Support", 1L, 10L, true),
                new AccountSummary(other, "Sales", 2L, 20L, false)), found);
        assertTrue(host.inboundAccounts("unknown").isEmpty());
        assertTrue(host.inboundAccounts(null).isEmpty());
    }

    private long save(String type, String name, Long tenant, Long workspace, boolean enabled) {
        InboundAccount a = new InboundAccount();
        a.setAdapterType(type);
        a.setName(name);
        a.setTenantId(tenant);
        a.setWorkspaceId(workspace);
        a.setEnabled(enabled);
        a.setSettings("{\"password\":\"${SECRET}\"}");
        a.setCreatedAt(Instant.now());
        return accounts.save(a).getId();
    }
}
