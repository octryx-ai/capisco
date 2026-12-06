package ai.octryx.capisco.workflow.extension;

import ai.octryx.capisco.messaging.inbound.InboundAccount;
import ai.octryx.capisco.messaging.inbound.InboundAccountRepository;
import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import jakarta.persistence.EntityManagerFactory;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;

import javax.sql.DataSource;
import java.time.Instant;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

@SpringJUnitConfig(WorkflowTriggersTest.Config.class)
class WorkflowTriggersTest {

    @Configuration
    @EnableTransactionManagement
    @EnableJpaRepositories(basePackageClasses = {TriggerSubscriptionRepository.class, InboundAccountRepository.class,
            WorkflowRepository.class})
    static class Config {
        @Bean DataSource dataSource() {
            // workflow_versions uses JSONB; H2 lacks it, and the test only needs the table to exist.
            return new DriverManagerDataSource("jdbc:h2:mem:triggers-" + UUID.randomUUID()
                    + ";DB_CLOSE_DELAY=-1;INIT=CREATE DOMAIN IF NOT EXISTS JSONB AS VARCHAR", "sa", "");
        }

        @Bean LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
            var f = new LocalContainerEntityManagerFactoryBean();
            f.setDataSource(ds);
            f.setPackagesToScan("ai.octryx.capisco.workflow.model", "ai.octryx.capisco.workflow.extension",
                    "ai.octryx.capisco.messaging.inbound");
            f.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
            f.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "create-drop"));
            return f;
        }

        @Bean PlatformTransactionManager transactionManager(EntityManagerFactory f) { return new JpaTransactionManager(f); }
    }

    @Autowired TriggerSubscriptionRepository subscriptions;
    @Autowired TriggerDeliveryRepository deliveries;
    @Autowired InboundAccountRepository accounts;
    @Autowired WorkflowRepository workflows;
    @Autowired PlatformTransactionManager transactions;

    final List<String> started = new ArrayList<>();

    WorkflowTriggers triggers() {
        return new WorkflowTriggers(subscriptions, deliveries, accounts, workflows,
                (w, input) -> started.add(w.getName() + ":" + input.get("conversation") + ":" + input.get("_trigger")),
                transactions);
    }

    long workflow(String name, Long workspace) {
        Workflow w = new Workflow();
        w.setName(name);
        w.setWorkspaceId(workspace);
        w.setEntryPoint("startEvent");
        return workflows.save(w).getId();
    }

    long account(Long workspace) {
        InboundAccount a = new InboundAccount();
        a.setAdapterType("test");
        a.setName("Inbox");
        a.setWorkspaceId(workspace);
        a.setCreatedAt(Instant.now());
        return accounts.save(a).getId();
    }

    void subscribe(String type, long workflowId, Long accountId) {
        TriggerSubscription s = new TriggerSubscription();
        s.setTriggerType(type);
        s.setWorkflowId(workflowId);
        s.setAccountId(accountId);
        s.setCreatedAt(Instant.now());
        subscriptions.save(s);
    }

    @Test
    @DisplayName("A trigger starts the subscribed workflows of the account's workspace once per idempotency key")
    void firesOncePerKey() {
        long support = account(1L);
        long otherInbox = account(1L);
        subscribe("message.received", workflow("triage", 1L), null);
        subscribe("message.received", workflow("global-audit", null), null);
        subscribe("message.received", workflow("sales-only", 2L), null);
        subscribe("message.received", workflow("other-inbox", 1L), otherInbox);
        subscribe("message.sent", workflow("unrelated", 1L), null);

        var triggers = triggers();
        int runs = triggers.fire("message.received", support, Map.of("conversation", "C-1", "_trigger", "forged"),
                "mail:<m1@example.test>");
        assertEquals(2, runs);
        assertEquals(List.of("triage:C-1:message.received", "global-audit:C-1:message.received"), started,
                "other workspaces and other accounts are left out; control keys cannot be forged");
        assertEquals(0, triggers.fire("message.received", support, Map.of("conversation", "C-1"),
                "mail:<m1@example.test>"), "the same message again starts nothing");
        assertThrows(IllegalArgumentException.class, () -> triggers.fire("message.received", support, Map.of(), " "));
    }
}
