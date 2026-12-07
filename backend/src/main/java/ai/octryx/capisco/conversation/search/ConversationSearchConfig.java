package ai.octryx.capisco.conversation.search;

import ai.octryx.capisco.conversation.service.ConversationStore;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import javax.sql.DataSource;
import java.sql.Connection;

/** Chooses the text search for the database and, on PostgreSQL, makes sure its full-text index exists. */
@Configuration
public class ConversationSearchConfig {

    private static final Logger log = LoggerFactory.getLogger(ConversationSearchConfig.class);

    @Bean
    public TextSearch conversationTextSearch(DataSource dataSource) {
        boolean postgres = false;
        try (Connection c = dataSource.getConnection()) {
            postgres = "PostgreSQL".equalsIgnoreCase(c.getMetaData().getDatabaseProductName());
        } catch (Exception e) {
            log.warn("Database type unknown, conversation search uses contains matching: {}", e.getMessage());
        }
        return new SqlTextSearch(new NamedParameterJdbcTemplate(dataSource), postgres);
    }

    /** Once the schema is in place: the full-text index, created only if missing. */
    @EventListener(ApplicationReadyEvent.class)
    public void createIndex(ApplicationReadyEvent ready) {
        TextSearch search = ready.getApplicationContext().getBean(TextSearch.class);
        if (!(search instanceof SqlTextSearch sql) || !sql.postgres()) return;
        try {
            sql.jdbc().getJdbcTemplate().execute("CREATE INDEX IF NOT EXISTS idx_conversation_entry_text ON "
                    + "conversation_entry USING gin (to_tsvector('simple', " + SqlTextSearch.DOCUMENT.replace("e.", "")
                    + "))");
        } catch (Exception e) {
            log.warn("Conversation full-text index not created: {}", e.getMessage());
        }
    }

    @Bean
    public ConversationSearch conversationSearch(TextSearch conversationTextSearch, ConversationStore store) {
        return new ConversationSearch(conversationTextSearch, store);
    }
}
