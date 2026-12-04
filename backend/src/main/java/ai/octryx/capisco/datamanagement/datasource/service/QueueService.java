package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import software.amazon.awssdk.services.sqs.SqsClient;
import software.amazon.awssdk.services.sqs.model.*;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Send and receive path for SQS data sources. Credentials and region come, as with DynamoDB, from
 * the cloud account or from the default chain (IRSA in the cluster) - one account serves both
 * services.
 */
@Service
public class QueueService {

    private static final Logger logger = LoggerFactory.getLogger(QueueService.class);
    private static final int MAX_RECEIVE = 10;

    private final DataSourceRepository dataSourceRepository;
    private final AwsClientConfiguration awsSupport;
    private final ai.octryx.capisco.environment.EnvironmentVariableService variables;

    public QueueService(DataSourceRepository dataSourceRepository, AwsClientConfiguration awsSupport,
                        ai.octryx.capisco.environment.EnvironmentVariableService variables) {
        this.dataSourceRepository = dataSourceRepository;
        this.awsSupport = awsSupport;
        this.variables = variables;
    }

    // ------------------------------------------------------------------ Send

    @Transactional(readOnly = true)
    public Map<String, Object> send(Long dataSourceId, Map<String, Object> request) {
        DataSource ds = load(dataSourceId);
        return sendWithDataSource(ds, request);
    }

    public Map<String, Object> sendWithDataSource(DataSource ds, Map<String, Object> request) {
        checkType(ds);
        String queueUrl = queueUrl(ds, request);
        Object body = request.get("message");
        if (body == null || String.valueOf(body).isBlank()) {
            throw new IllegalArgumentException("The field 'message' is mandatory");
        }

        try (SqsClient client = sqs(ds)) {
            SendMessageRequest.Builder builder = SendMessageRequest.builder()
                    .queueUrl(queueUrl)
                    .messageBody(String.valueOf(body));

            // FIFO queues need a group; deduplication is optional
            if (request.get("messageGroupId") != null) {
                builder.messageGroupId(String.valueOf(request.get("messageGroupId")));
            }
            if (request.get("messageDeduplicationId") != null) {
                builder.messageDeduplicationId(String.valueOf(request.get("messageDeduplicationId")));
            }
            if (request.get("delaySeconds") != null) {
                builder.delaySeconds(asInt(request.get("delaySeconds"), 0));
            }
            if (request.get("attributes") instanceof Map<?, ?> attrs && !attrs.isEmpty()) {
                Map<String, MessageAttributeValue> mav = new LinkedHashMap<>();
                attrs.forEach((k, v) -> mav.put(String.valueOf(k), MessageAttributeValue.builder()
                        .dataType("String").stringValue(String.valueOf(v)).build()));
                builder.messageAttributes(mav);
            }

            SendMessageResponse resp = client.sendMessage(builder.build());
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("success", true);
            out.put("messageId", resp.messageId());
            out.put("queueUrl", queueUrl);
            logger.info("SQS send to '{}': messageId={}", ds.getName(), resp.messageId());
            return out;
        }
    }

    // ------------------------------------------------------------------ Receive

    /**
     * Fetches messages. Without "delete" they survive the visibility timeout -
     * so one can look into a queue without risk.
     */
    @Transactional(readOnly = true)
    public Map<String, Object> receive(Long dataSourceId, Map<String, Object> request) {
        DataSource ds = load(dataSourceId);
        checkType(ds);
        String queueUrl = queueUrl(ds, request);
        int max = Math.min(asInt(request.get("maxMessages"), 1), MAX_RECEIVE);
        int wait = Math.min(asInt(request.get("waitSeconds"), 0), 20);
        boolean delete = Boolean.TRUE.equals(request.get("delete"));

        try (SqsClient client = sqs(ds)) {
            ReceiveMessageResponse resp = client.receiveMessage(ReceiveMessageRequest.builder()
                    .queueUrl(queueUrl)
                    .maxNumberOfMessages(max)
                    .waitTimeSeconds(wait)
                    .messageAttributeNames("All")
                    .build());

            List<Map<String, Object>> received = new ArrayList<>();
            for (Message m : resp.messages()) {
                Map<String, Object> entry = new LinkedHashMap<>();
                entry.put("messageId", m.messageId());
                entry.put("body", m.body());
                entry.put("receiptHandle", m.receiptHandle());
                received.add(entry);
                if (delete) {
                    client.deleteMessage(DeleteMessageRequest.builder()
                            .queueUrl(queueUrl).receiptHandle(m.receiptHandle()).build());
                }
            }
            Map<String, Object> out = new LinkedHashMap<>();
            out.put("success", true);
            out.put("queueUrl", queueUrl);
            out.put("messages", received);
            out.put("deleted", delete);
            return out;
        }
    }

    /** Connection test: reads the queue attributes (queue depth). */
    public Map<String, Object> pingDataSource(DataSource ds) {
        Map<String, Object> out = new LinkedHashMap<>();
        try {
            String queueUrl = queueUrl(ds, Map.of());
            try (SqsClient client = sqs(ds)) {
                GetQueueAttributesResponse resp = client.getQueueAttributes(GetQueueAttributesRequest.builder()
                        .queueUrl(queueUrl)
                        .attributeNames(QueueAttributeName.APPROXIMATE_NUMBER_OF_MESSAGES,
                                QueueAttributeName.APPROXIMATE_NUMBER_OF_MESSAGES_NOT_VISIBLE)
                        .build());
                out.put("queueUrl", queueUrl);
                out.put("messagesAvailable", resp.attributes().get(QueueAttributeName.APPROXIMATE_NUMBER_OF_MESSAGES));
                out.put("messagesInFlight",
                        resp.attributes().get(QueueAttributeName.APPROXIMATE_NUMBER_OF_MESSAGES_NOT_VISIBLE));
            }
            out.put("success", true);
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            out.put("success", false);
            out.put("message", e.getMessage());
        }
        return out;
    }

    // ------------------------------------------------------------------ Helpers

    private SqsClient sqs(DataSource ds) {
        return awsSupport.configure(SqsClient.builder(), ds, 9324).build();
    }

    private void checkType(DataSource ds) {
        if (ds.getSourceType() != DataSourceType.SQS) {
            throw new IllegalArgumentException(
                    "Datasource '" + ds.getName() + "' is not a queue (" + ds.getSourceType() + ")");
        }
    }

    private String queueUrl(DataSource ds, Map<String, Object> request) {
        Object fromRequest = request != null ? request.get("queueUrl") : null;
        if (fromRequest != null && !String.valueOf(fromRequest).isBlank()) {
            return String.valueOf(fromRequest);
        }
        String configured = ds.getAdditionalParameters() != null
                ? ds.getAdditionalParameters().get("queueUrl") : null;
        if (configured == null || configured.isBlank()) {
            throw new IllegalArgumentException(
                    "The queue URL is missing: configure it on the data source '" + ds.getName() + "' or pass it in the call");
        }
        // Resolve ${NAME} only here: the queue address contains account and
        // region and therefore differs per environment. The data source holds
        // the reference, what is sent to is the resolved value.
        return variables.resolve(configured);
    }

    public DataSource load(Long id) {
        return dataSourceRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("DataSource not found with id: " + id));
    }

    /** Queue data source by name - for workflow nodes that carry the name. */
    public DataSource loadByName(String name) {
        return dataSourceRepository.findByName(name)
                .orElseThrow(() -> new EntityNotFoundException("Queue datasource not found: " + name));
    }

    private static int asInt(Object o, int fallback) {
        if (o == null) return fallback;
        if (o instanceof Number n) return n.intValue();
        try {
            return Integer.parseInt(String.valueOf(o).trim());
        } catch (NumberFormatException e) {
            return fallback;
        }
    }
}
