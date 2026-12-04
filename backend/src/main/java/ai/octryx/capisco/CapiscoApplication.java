package ai.octryx.capisco;

import ai.octryx.capisco.config.ModuleJarExcludeFilter;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.AutoConfigurationExcludeFilter;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.context.TypeExcludeFilter;
import org.springframework.boot.jms.autoconfigure.health.JmsHealthContributorAutoConfiguration;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.scheduling.annotation.EnableScheduling;

// The JMS health check is excluded as a class so a Spring upgrade that moves it breaks the build.
// Module jars are never component-scanned; modules contribute through the module API's ServiceLoader SPI only.
@SpringBootConfiguration
@EnableAutoConfiguration(exclude = JmsHealthContributorAutoConfiguration.class)
@ComponentScan(excludeFilters = {
        @ComponentScan.Filter(type = FilterType.CUSTOM, classes = TypeExcludeFilter.class),
        @ComponentScan.Filter(type = FilterType.CUSTOM, classes = AutoConfigurationExcludeFilter.class),
        @ComponentScan.Filter(type = FilterType.CUSTOM, classes = ModuleJarExcludeFilter.class)})
@EnableScheduling
public class CapiscoApplication {

    public static void main(String[] args) {
        SpringApplication.run(CapiscoApplication.class, args);
    }

}
