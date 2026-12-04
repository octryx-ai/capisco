package ai.octryx.capisco.workflow.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jms.core.JmsTemplate;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.TimeUnit;

/**
 * Publishes workflow messages to Kafka, ActiveMQ/JMS or SQS. Without a configured broker the node
 * returns a clear error.
 */
@Service
public class QueueNodeService {

    private static final Logger logger = LoggerFactory.getLogger(QueueNodeService.class);

    private final ObjectProvider<KafkaTemplate<Object, Object>> kafkaTemplateProvider;
    private final ObjectProvider<JmsTemplate> jmsTemplateProvider;
    private final ObjectMapper objectMapper;

    public QueueNodeService(ObjectProvider<KafkaTemplate<Object, Object>> kafkaTemplateProvider,
                            ObjectProvider<JmsTemplate> jmsTemplateProvider,
                            ObjectMapper objectMapper) {
        this.kafkaTemplateProvider = kafkaTemplateProvider;
        this.jmsTemplateProvider = jmsTemplateProvider;
        this.objectMapper = objectMapper;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.datamanagement.datasource.service.QueueService queueService;

    /** SQS queues are data sources: "destination" names the data source, "key" is the FIFO MessageGroupId. */
    private Map<String, Object> publishSqs(String destination, String key, String body) {
        if (queueService == null) {
            return error("SQS is not available");
        }
        var ds = queueService.loadByName(destination);
        Map<String, Object> request = new HashMap<>();
        request.put("message", body);
        if (key != null && !key.isBlank()) {
            request.put("messageGroupId", key);
        }
        return queueService.sendWithDataSource(ds, request);
    }

    /** Sends an already resolved payload; brokerType is kafka, activemq or sqs, key is optional. */
    public Map<String, Object> publish(String brokerType, String destination, String key, Object payload) {
        Map<String, Object> result = new HashMap<>();
        try {
            if (destination == null || destination.isBlank()) {
                return error("Queue node: the destination (topic/queue) is missing");
            }
            String body = payload instanceof String
                    ? (String) payload
                    : objectMapper.writeValueAsString(payload != null ? payload : Map.of());

            String type = brokerType != null ? brokerType.toLowerCase() : "kafka";
            switch (type) {
                case "sqs" -> {
                    return publishSqs(destination, key, body);
                }
                case "kafka" -> {
                    KafkaTemplate<Object, Object> kafka = kafkaTemplateProvider.getIfAvailable();
                    if (kafka == null) {
                        return error("Kafka is not configured (spring.kafka.bootstrap-servers)");
                    }
                    // Synchronous with a timeout, so the workflow gets a real result.
                    var meta = kafka.send(destination, key, body).get(10, TimeUnit.SECONDS);
                    result.put("partition", meta.getRecordMetadata().partition());
                    result.put("offset", meta.getRecordMetadata().offset());
                }
                case "activemq", "jms" -> {
                    JmsTemplate jms = jmsTemplateProvider.getIfAvailable();
                    if (jms == null) {
                        return error("ActiveMQ is not configured (spring.activemq.broker-url)");
                    }
                    jms.convertAndSend(destination, body);
                }
                default -> {
                    return error("Unknown broker type: " + brokerType + " (kafka|activemq)");
                }
            }
            result.put("success", true);
            result.put("brokerType", type);
            result.put("destination", destination);
            result.put("payloadSize", body.length());
            logger.info("Queue node sent message to {} '{}' ({} bytes)", type, destination, body.length());
            return result;
        } catch (Exception e) {
            logger.error("Queue node send failed: {}", e.getMessage());
            return error("Sending failed: " + e.getMessage());
        }
    }

    private Map<String, Object> error(String message) {
        Map<String, Object> result = new HashMap<>();
        result.put("success", false);
        result.put("error", message);
        return result;
    }
}
