package ai.octryx.capisco.audit.config;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.LoggerContext;
import ch.qos.logback.classic.encoder.PatternLayoutEncoder;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.ConsoleAppender;
import ch.qos.logback.core.rolling.RollingFileAppender;
import ch.qos.logback.core.rolling.SizeAndTimeBasedRollingPolicy;
import ch.qos.logback.core.util.FileSize;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;

import jakarta.annotation.PostConstruct;

/** A separate logger (file and stdout) for access log events, when auditing is enabled. */
@Configuration
public class AccessLogLoggerConfiguration {

    @Value("${app.audit.enabled:false}")
    private boolean auditEnabled;

    @Value("${app.audit.log-file:./logs/audit.log}")
    private String accessLogFile;

    @Value("${app.audit.pattern:%d{yyyy-MM-dd HH:mm:ss.SSS} [%thread] AUDIT %logger{36} - %msg%n}")
    private String accessLogPattern;

    @Value("${app.audit.max-history:30}")
    private int maxHistory;

    @Value("${app.audit.max-file-size:10MB}")
    private String maxFileSize;

    /** All rolled files together - not the size of one file (that is max-file-size). */
    @Value("${app.audit.total-size-cap:1GB}")
    private String totalSizeCap;

    @PostConstruct
    public void configureAccessLogger() {
        if (!auditEnabled) {
            return;
        }
        
        LoggerContext loggerContext = (LoggerContext) LoggerFactory.getILoggerFactory();
        
        Logger accessLogLogger = loggerContext.getLogger("AUDIT_LOGGER");
        accessLogLogger.setAdditive(false);  // Don't inherit appenders from parent
        accessLogLogger.setLevel(Level.INFO);
        
        // No file configured (the container image): stdout only.
        if (accessLogFile == null || accessLogFile.isBlank()) {
            addConsoleAppender(loggerContext, accessLogLogger);
            return;
        }

        RollingFileAppender<ILoggingEvent> fileAppender = new RollingFileAppender<>();
        fileAppender.setContext(loggerContext);
        fileAppender.setName("AUDIT_FILE_APPENDER");
        fileAppender.setFile(accessLogFile);
        
        // By day AND size: "%i" in the pattern needs the size-and-time policy, or the appender never starts.
        SizeAndTimeBasedRollingPolicy<ILoggingEvent> rollingPolicy = new SizeAndTimeBasedRollingPolicy<>();
        rollingPolicy.setContext(loggerContext);
        rollingPolicy.setParent(fileAppender);
        rollingPolicy.setMaxHistory(maxHistory);
        rollingPolicy.setFileNamePattern(accessLogFile + ".%d{yyyy-MM-dd}.%i.gz");
        rollingPolicy.setMaxFileSize(FileSize.valueOf(maxFileSize));
        rollingPolicy.setTotalSizeCap(FileSize.valueOf(totalSizeCap));
        rollingPolicy.start();
        
        fileAppender.setRollingPolicy(rollingPolicy);
        
        PatternLayoutEncoder encoder = new PatternLayoutEncoder();
        encoder.setContext(loggerContext);
        encoder.setPattern(accessLogPattern);
        encoder.start();
        
        fileAppender.setEncoder(encoder);
        fileAppender.start();
        
        accessLogLogger.addAppender(fileAppender);
        
        addConsoleAppender(loggerContext, accessLogLogger);
    }

    /** Audit events on stdout as well - where a container platform collects them. */
    private void addConsoleAppender(LoggerContext loggerContext, Logger accessLogLogger) {
        ConsoleAppender<ILoggingEvent> consoleAppender = new ConsoleAppender<>();
        consoleAppender.setContext(loggerContext);
        consoleAppender.setName("AUDIT_CONSOLE_APPENDER");
        
        PatternLayoutEncoder consoleEncoder = new PatternLayoutEncoder();
        consoleEncoder.setContext(loggerContext);
        consoleEncoder.setPattern(accessLogPattern);
        consoleEncoder.start();
        
        consoleAppender.setEncoder(consoleEncoder);
        consoleAppender.start();
        
        accessLogLogger.addAppender(consoleAppender);
    }
}