package ai.octryx.capisco.config;

import jakarta.jms.ConnectionFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.health.autoconfigure.contributor.ConditionalOnEnabledHealthIndicator;
import org.springframework.boot.jms.health.JmsHealthIndicator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Registers the JMS health check only where a broker address is configured, instead of Boot's always-on probe of localhost.
 * {@code management.health.jms.enabled} still switches it off.
 */
@Configuration
public class JmsHealthConfig {

    /**
     * The bean name matters twice: it becomes the "jms" entry under
     * /actuator/health, and the excluded auto-configuration would step back for
     * a bean of this name if the exclusion were ever dropped.
     */
    @Bean
    @ConditionalOnProperty(name = "spring.activemq.broker-url")
    @ConditionalOnEnabledHealthIndicator("jms")
    public JmsHealthIndicator jmsHealthIndicator(ConnectionFactory connectionFactory) {
        return new JmsHealthIndicator(connectionFactory);
    }
}
