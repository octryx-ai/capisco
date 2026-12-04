package ai.octryx.capisco.config;

import jakarta.jms.ConnectionFactory;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.jms.health.JmsHealthIndicator;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import java.lang.reflect.Proxy;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * A health endpoint is only worth reading if it can also say "fine". The JMS
 * check therefore has to follow the broker address instead of probing a default
 * one: without a broker the endpoint would be DOWN from the first second, and a
 * permanent alarm is indistinguishable from a real one.
 */
class JmsHealthConfigTest {

    /**
     * The check is only registered here, never called - a stub that refuses
     * every connection is enough and cannot accidentally open one. Only the
     * Object methods have to answer: the container calls toString on beans.
     */
    private static ConnectionFactory brokerStub() {
        return (ConnectionFactory) Proxy.newProxyInstance(
                ConnectionFactory.class.getClassLoader(),
                new Class<?>[]{ConnectionFactory.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "toString" -> "broker stub";
                    case "hashCode" -> System.identityHashCode(proxy);
                    case "equals" -> proxy == args[0];
                    default -> throw new UnsupportedOperationException("no broker in this test");
                });
    }

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(JmsHealthConfig.class)
            .withBean(ConnectionFactory.class, JmsHealthConfigTest::brokerStub);

    @Test
    @DisplayName("Without a broker address there is no JMS check")
    void noBrokerNoCheck() {
        runner.run(context -> assertThat(context).doesNotHaveBean(JmsHealthIndicator.class));
    }

    @Test
    @DisplayName("A configured broker address brings the JMS check")
    void aConfiguredBrokerBringsTheCheck() {
        runner.withPropertyValues("spring.activemq.broker-url=tcp://localhost:61616")
                .run(context -> assertThat(context).hasSingleBean(JmsHealthIndicator.class));
    }

    @Test
    @DisplayName("The standard switch still turns the check off")
    void theStandardSwitchStillWins() {
        runner.withPropertyValues("spring.activemq.broker-url=tcp://localhost:61616",
                        "management.health.jms.enabled=false")
                .run(context -> assertThat(context).doesNotHaveBean(JmsHealthIndicator.class));
    }
}
