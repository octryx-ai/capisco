package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.environment.EnvironmentVariableService;
import redis.clients.jedis.Jedis;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;

/** Opens Redis and DynamoDB connections for a key-value data source. */
class KeyValueConnections {

    private final AwsClientConfiguration awsSupport;
    private final EnvironmentVariableService variables;

    KeyValueConnections(AwsClientConfiguration awsSupport, EnvironmentVariableService variables) {
        this.awsSupport = awsSupport;
        this.variables = variables;
    }

    Jedis jedis(DataSource ds) {
        if (ds.getHost() == null || ds.getPort() == null) {
            throw new IllegalArgumentException("Redis-Datasource '" + ds.getName() + "' needs a host and a port");
        }
        // ${NAME} references are resolved only here; the data source keeps the reference.
        Jedis jedis = new Jedis(variables.resolve(ds.getHost()), ds.getPort(), 5000);
        String password = variables.resolve(ds.getPassword());
        if (password != null && !password.isBlank()) {
            jedis.auth(password);
        }
        if (ds.getDatabase() != null && !ds.getDatabase().isBlank()) {
            try {
                jedis.select(Integer.parseInt(ds.getDatabase().trim()));
            } catch (NumberFormatException e) {
                jedis.close();
                throw new IllegalArgumentException("The Redis database has to be an index (number): " + ds.getDatabase());
            }
        }
        return jedis;
    }

    /** Region, endpoint (VPC endpoint or dynamodb-local on port 8000) and credentials from the shared AWS binding. */
    DynamoDbClient dynamo(DataSource ds) {
        return awsSupport.configure(DynamoDbClient.builder(), ds, 8000).build();
    }
}
