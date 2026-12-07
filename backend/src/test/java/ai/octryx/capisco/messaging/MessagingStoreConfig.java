package ai.octryx.capisco.messaging;

import ai.octryx.capisco.conversation.service.*;
import ai.octryx.capisco.conversation.repository.*;
import ai.octryx.capisco.messaging.inbound.InboundAccountRepository;
import ai.octryx.capisco.outbox.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManagerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;

import javax.sql.DataSource;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Conversations, outbox and inbound accounts on an in-memory H2 database of their own, with two scripted channels:
 * {@code test} (an interrupted send is uncertain) and {@code safe} (it may be resent).
 */
@Configuration
@EnableTransactionManagement(proxyTargetClass = true)
@EnableJpaRepositories(basePackageClasses = {ConversationRepository.class, OutboxMessageRepository.class,
        InboundAccountRepository.class, ai.octryx.capisco.conversation.snippet.ConversationSnippetRepository.class})
@Import({ConversationStore.class, ConversationWriter.class, ConversationMerges.class, ModuleConversations.class,
        ModuleConversationSends.class, ModuleConversationFiles.class, EntryDeliveryStatus.class, OutboxService.class,
        OutboxWorker.class})
public class MessagingStoreConfig {

    @Bean
    DataSource dataSource() {
        return new DriverManagerDataSource("jdbc:h2:mem:messaging-" + UUID.randomUUID() + ";DB_CLOSE_DELAY=-1", "sa", "");
    }

    @Bean
    LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
        var f = new LocalContainerEntityManagerFactoryBean();
        f.setDataSource(ds);
        f.setPackagesToScan("ai.octryx.capisco.conversation.model", "ai.octryx.capisco.conversation.snippet",
                "ai.octryx.capisco.outbox",
                "ai.octryx.capisco.messaging.inbound");
        f.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
        f.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "create-drop"));
        return f;
    }

    @Bean
    PlatformTransactionManager transactionManager(EntityManagerFactory f) {
        return new JpaTransactionManager(f);
    }

    @Bean
    ObjectMapper objectMapper() {
        return new ObjectMapper();
    }

    @Bean
    ScriptedChannel testChannel() {
        return new ScriptedChannel("test", false);
    }

    @Bean
    ScriptedChannel safeChannel() {
        return new ScriptedChannel("safe", true);
    }

    @Bean
    MessageChannels messageChannels(ScriptedChannel testChannel, ScriptedChannel safeChannel) {
        return MessageChannels.of(List.of(testChannel, safeChannel));
    }

    @Bean
    OutboxSettings outboxSettings() {
        return new OutboxSettings(3, 30, 3600, 60, 20);
    }

    @Bean
    ConversationReferences conversationReferences() {
        return new ConversationReferences("T");
    }
}
