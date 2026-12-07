package ai.octryx.capisco.workflow.event;

import ai.octryx.capisco.messaging.inbound.InboundAccountRepository;
import ai.octryx.capisco.workflow.extension.TriggerDeliveryRepository;
import ai.octryx.capisco.workflow.extension.TriggerSubscription;
import ai.octryx.capisco.workflow.extension.TriggerSubscriptionRepository;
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
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.AbstractExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.function.BiConsumer;

import static org.junit.jupiter.api.Assertions.*;

@SpringJUnitConfig(WorkspaceEventsTest.Config.class)
class WorkspaceEventsTest {

    @Configuration
    @EnableTransactionManagement
    @EnableJpaRepositories(basePackageClasses = {TriggerSubscriptionRepository.class, InboundAccountRepository.class,
            WorkflowRepository.class})
    static class Config {
        @Bean DataSource dataSource() {
            return new DriverManagerDataSource("jdbc:h2:mem:events-" + UUID.randomUUID()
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

    /** Runs every task at once in the calling thread, so the test sees the runs without waiting. */
    static final class Direct extends AbstractExecutorService {
        @Override public void execute(Runnable command) { command.run(); }
        @Override public void shutdown() { }
        @Override public List<Runnable> shutdownNow() { return List.of(); }
        @Override public boolean isShutdown() { return false; }
        @Override public boolean isTerminated() { return false; }
        @Override public boolean awaitTermination(long timeout, TimeUnit unit) { return true; }
    }

    @Autowired TriggerSubscriptionRepository subscriptions;
    @Autowired TriggerDeliveryRepository deliveries;
    @Autowired WorkflowRepository workflows;
    @Autowired PlatformTransactionManager transactions;

    final List<String> started = new ArrayList<>();

    WorkspaceEvents events(BiConsumer<Workflow, Map<String, Object>> also) {
        WorkspaceEvents[] self = new WorkspaceEvents[1];
        self[0] = new WorkspaceEvents(subscriptions, deliveries, workflows, (w, input) -> {
            started.add(w.getName() + ":" + input.get("conversation") + ":" + input.get("_trigger"));
            also.accept(w, input);
        }, transactions, new Direct());
        return self[0];
    }

    long workflow(String name, Long workspace, Workflow.ExecutionKind kind) {
        Workflow w = new Workflow();
        w.setName(name);
        w.setWorkspaceId(workspace);
        w.setEntryPoint("startEvent");
        w.setExecutionKind(kind);
        w.setActive(true);
        return workflows.save(w).getId();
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
    @DisplayName("An event starts the subscribed user workflows of its own workspace, once per key")
    void ownWorkspaceOnce() {
        subscribe(CoreEvents.ENTRY_ADDED, workflow("notify", 1L, Workflow.ExecutionKind.USER), null);
        subscribe(CoreEvents.ENTRY_ADDED, workflow("other-space", 2L, Workflow.ExecutionKind.USER), null);
        subscribe(CoreEvents.ENTRY_ADDED, workflow("global", null, Workflow.ExecutionKind.USER), null);
        subscribe(CoreEvents.ENTRY_ADDED, workflow("system", 1L, Workflow.ExecutionKind.SYSTEM), null);
        subscribe(CoreEvents.ENTRY_ADDED, workflow("inbox-bound", 1L, Workflow.ExecutionKind.USER), 7L);
        var events = events((w, i) -> { });
        events.publish(CoreEvents.ENTRY_ADDED, 1L, Map.of("conversation", "C-1", "_trigger", "forged"), "entry:1");
        events.publish(CoreEvents.ENTRY_ADDED, 1L, Map.of("conversation", "C-1"), "entry:1");
        assertEquals(List.of("notify:C-1:conversation.entry-added"), started);
    }

    @Test
    @DisplayName("Inside a transaction the event waits for the commit, and a rollback drops it")
    void afterCommitOnly() {
        subscribe("event.ticket.assigned", workflow("on-assign", 1L, Workflow.ExecutionKind.USER), null);
        var events = events((w, i) -> { });
        var tx = new TransactionTemplate(transactions);
        tx.executeWithoutResult(s -> {
            events.publish("event.ticket.assigned", 1L, Map.of("conversation", "C-2"), "emit:a");
            assertTrue(started.isEmpty(), "nothing runs before the commit");
        });
        assertEquals(List.of("on-assign:C-2:event.ticket.assigned"), started);
        tx.executeWithoutResult(s -> {
            events.publish("event.ticket.assigned", 1L, Map.of("conversation", "C-3"), "emit:b");
            s.setRollbackOnly();
        });
        assertEquals(1, started.size(), "a rolled back change announces nothing");
    }

    @Test
    @DisplayName("A workflow that keeps emitting its own event stops after a few levels")
    void depthLimit() {
        subscribe("event.ping", workflow("echo", 1L, Workflow.ExecutionKind.USER), null);
        WorkspaceEvents[] holder = new WorkspaceEvents[1];
        holder[0] = events((w, input) -> holder[0].publish("event.ping", 1L, Map.of(), "emit:" + UUID.randomUUID()));
        holder[0].publish("event.ping", 1L, Map.of(), "emit:start");
        assertEquals(WorkspaceEvents.MAX_DEPTH, started.size());
    }

    @Test
    @DisplayName("Custom event names are checked")
    void customNames() {
        assertEquals("event.ticket.assigned", EmitEventNode.type("Ticket.Assigned"));
        assertEquals("event.sla-breached", EmitEventNode.type("event.sla-breached"));
        assertThrows(IllegalArgumentException.class, () -> EmitEventNode.type("bad name"));
        assertThrows(IllegalArgumentException.class, () -> EmitEventNode.type(""));
    }
}
