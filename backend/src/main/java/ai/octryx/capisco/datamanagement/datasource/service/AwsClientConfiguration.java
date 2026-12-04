package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.cloudaccount.CloudAccount;
import ai.octryx.capisco.datamanagement.cloudaccount.CloudAccountRepository;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.awscore.client.builder.AwsClientBuilder;
import software.amazon.awssdk.regions.Region;

import java.net.URI;

/** Region, endpoint and credentials for AWS connections - defined once, shared by DynamoDB and SQS. */
@Component
public class AwsClientConfiguration {

    private final CloudAccountRepository cloudAccountRepository;
    private final ai.octryx.capisco.environment.EnvironmentVariableService variables;

    public AwsClientConfiguration(CloudAccountRepository cloudAccountRepository,
                                ai.octryx.capisco.environment.EnvironmentVariableService variables) {
        this.cloudAccountRepository = cloudAccountRepository;
        this.variables = variables;
    }

    /** Region used when a data source names none - the usual AWS default; set "region" to choose another. */
    static final String DEFAULT_REGION = "us-east-1";

    /**
     * Sets region, endpoint override and credentials on the builder.
     *
     * @param localDefaultPort port for local emulators when none is set
     */
    public <B extends AwsClientBuilder<B, ?>> B configure(B builder, DataSource ds, int localDefaultPort) {
        // Resolve ${NAME} references only here, exactly as for the databases: the database and
        // every export hold the reference, the connection is made with the value.
        String region = variables.resolve(ds.getAdditionalParameters() != null
                ? ds.getAdditionalParameters().getOrDefault("region", DEFAULT_REGION)
                : DEFAULT_REGION);
        builder.region(Region.of(region));

        String host = variables.resolve(ds.getHost() != null ? ds.getHost().trim() : "");
        boolean isLocal = host.equals("localhost") || host.startsWith("127.");
        if (!host.isBlank()) {
            if (host.startsWith("http://") || host.startsWith("https://")) {
                builder.endpointOverride(URI.create(host));
            } else {
                String schema = isLocal ? "http" : "https";
                int port = ds.getPort() != null ? ds.getPort() : (isLocal ? localDefaultPort : 443);
                builder.endpointOverride(URI.create(schema + "://" + host + ":" + port));
            }
        }

        CloudAccount account = cloudAccount(ds);
        if (account != null && account.getRegion() != null && !account.getRegion().isBlank()
                && (ds.getAdditionalParameters() == null || !ds.getAdditionalParameters().containsKey("region"))) {
            builder.region(Region.of(variables.resolve(account.getRegion())));
        }

        String user = variables.resolve(ds.getUsername());
        String password = variables.resolve(ds.getPassword());
        boolean hasKeys = user != null && !user.isBlank()
                && password != null && !password.isBlank();
        if (account != null) {
            String key = variables.resolve(account.getAccessKeyId());
            String secret = variables.resolve(account.getSecretKey());
            if (account.getAuthMode() == CloudAccount.AuthMode.STATIC
                    && key != null && !key.isBlank()
                    && secret != null && !secret.isBlank()) {
                builder.credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(key, secret)));
            } else {
                builder.credentialsProvider(ownDefaultCredentials());
            }
        } else if (hasKeys) {
            builder.credentialsProvider(StaticCredentialsProvider.create(
                    AwsBasicCredentials.create(user, password)));
        } else if (isLocal) {
            builder.credentialsProvider(StaticCredentialsProvider.create(
                    AwsBasicCredentials.create("local", "local")));
        } else {
            builder.credentialsProvider(ownDefaultCredentials());
        }
        return builder;
    }

    /** A default-chain provider of its own for every client. */
    static DefaultCredentialsProvider ownDefaultCredentials() {
        return DefaultCredentialsProvider.builder().build();
    }

    /** Cloud account of the data source (additionalParameters.cloudAccountId), otherwise null. */
    public CloudAccount cloudAccount(DataSource ds) {
        if (ds.getAdditionalParameters() == null) return null;
        String id = ds.getAdditionalParameters().get("cloudAccountId");
        if (id == null || id.isBlank()) return null;
        try {
            return cloudAccountRepository.findById(Long.valueOf(id)).orElse(null);
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
