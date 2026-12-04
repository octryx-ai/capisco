package ai.octryx.capisco.workflow.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.jms.annotation.JmsListener;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;

/**
 * Inbound queue messages start workflows: a JSON object body becomes the input, anything else lands under "message".
 * Topic, key or queue name are added as _queueTopic, _queueKey or _queueName.
 */
@Configuration
public class WorkflowQueueTriggerListener {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowQueueTriggerListener.class);

    static Map<String, Object> parsePayload(ObjectMapper objectMapper, String body) {
        try {
            return objectMapper.readValue(body, new TypeReference<Map<String, Object>>() {});
        } catch (Exception e) {
            Map<String, Object> fallback = new HashMap<>();
            fallback.put("message", body);
            return fallback;
        }
    }

    /** Kafka: topics from the mapping, every topic starts its workflow. */
    @Component
    @ConditionalOnProperty(name = "app.workflow.queue-triggers.kafka.enabled", havingValue = "true")
    public static class KafkaTrigger {

        private final WorkflowQueueTriggerProperties properties;
        private final WorkflowService workflowService;
        private final ObjectMapper objectMapper;

        public KafkaTrigger(WorkflowQueueTriggerProperties properties,
                            WorkflowService workflowService,
                            ObjectMapper objectMapper) {
            this.properties = properties;
            this.workflowService = workflowService;
            this.objectMapper = objectMapper;
            logger.info("Kafka workflow triggers enabled: {}", properties.getKafka().mappingTable());
        }

        @KafkaListener(
                topics = "#{@workflowQueueTriggerProperties.kafka.topics()}",
                groupId = "${app.workflow.queue-triggers.kafka.group-id:capisco-workflow-triggers}")
        public void onMessage(ConsumerRecord<Object, Object> record) {
            String topic = record.topic();
            String workflowName = properties.getKafka().mappingTable().get(topic);
            if (workflowName == null || workflowName.isBlank()) {
                logger.warn("Kafka trigger: no workflow mapping for topic '{}'", topic);
                return;
            }
            try {
                Map<String, Object> input = ClientRunInput.withoutControlKeys(parsePayload(objectMapper,
                        record.value() != null ? record.value().toString() : "{}"));
                input.put("_queueTopic", topic);
                if (record.key() != null) {
                    input.put("_queueKey", record.key().toString());
                }
                Map<String, Object> result = workflowService.executeWorkflowByName(workflowName, input);
                logger.info("Kafka trigger: Topic '{}' -> Workflow '{}' -> Status {}",
                        topic, workflowName, result.get("status"));
            } catch (Exception e) {
                logger.error("Kafka trigger for topic '{}' failed: {}", topic, e.getMessage(), e);
            }
        }
    }

    /** ActiveMQ: one inbound queue starts the configured workflow. */
    @Component
    @ConditionalOnProperty(name = "app.workflow.queue-triggers.activemq.enabled", havingValue = "true")
    public static class ActivemqTrigger {

        private final WorkflowQueueTriggerProperties properties;
        private final WorkflowService workflowService;
        private final ObjectMapper objectMapper;

        public ActivemqTrigger(WorkflowQueueTriggerProperties properties,
                               WorkflowService workflowService,
                               ObjectMapper objectMapper) {
            this.properties = properties;
            this.workflowService = workflowService;
            this.objectMapper = objectMapper;
            logger.info("ActiveMQ workflow trigger enabled: queue '{}' -> workflow '{}'",
                    properties.getActivemq().getQueue(), properties.getActivemq().getWorkflow());
        }

        @JmsListener(destination = "${app.workflow.queue-triggers.activemq.queue:workflow-in}")
        public void onMessage(String body) {
            String workflowName = properties.getActivemq().getWorkflow();
            if (workflowName == null || workflowName.isBlank()) {
                logger.warn("ActiveMQ trigger: no target workflow configured");
                return;
            }
            try {
                Map<String, Object> input = ClientRunInput.withoutControlKeys(parsePayload(objectMapper, body));
                input.put("_queueName", properties.getActivemq().getQueue());
                Map<String, Object> result = workflowService.executeWorkflowByName(workflowName, input);
                logger.info("ActiveMQ trigger: Queue '{}' -> Workflow '{}' -> Status {}",
                        properties.getActivemq().getQueue(), workflowName, result.get("status"));
            } catch (Exception e) {
                logger.error("ActiveMQ trigger failed: {}", e.getMessage(), e);
            }
        }
    }
}
