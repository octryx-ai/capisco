package ai.octryx.capisco.datamanagement.datasource.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;

import static org.junit.jupiter.api.Assertions.assertNotSame;

/**
 * Closing one AWS client must not close the credentials of the next one (regression: a shared default provider,
 * closed with the first DynamoDB client, broke every later write with "Connection pool shut down").
 */
class AwsCredentialsOwnershipTest {

    @Test
    @DisplayName("Every client gets a default-chain provider of its own")
    void ownProviderPerClient() {
        DefaultCredentialsProvider first = AwsClientConfiguration.ownDefaultCredentials();
        DefaultCredentialsProvider second = AwsClientConfiguration.ownDefaultCredentials();
        assertNotSame(first, second);
        first.close();
        assertNotSame(DefaultCredentialsProvider.create(), second, "the shared instance is never handed out");
    }
}
