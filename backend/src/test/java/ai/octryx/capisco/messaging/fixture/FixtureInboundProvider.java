package ai.octryx.capisco.messaging.fixture;

import ai.octryx.capisco.moduleapi.inbound.AdapterAccount;
import ai.octryx.capisco.moduleapi.inbound.InboundAdapter;
import ai.octryx.capisco.moduleapi.inbound.InboundAdapterProvider;
import ai.octryx.capisco.moduleapi.inbound.InboundSession;
import ai.octryx.capisco.moduleapi.inbound.PollOutcome;
import ai.octryx.capisco.moduleapi.messaging.MessagingHost;
import ai.octryx.capisco.moduleapi.messaging.SettingField;

import java.util.Arrays;
import java.util.List;

/** Test-only module: one valid adapter, one with an invalid type and a null entry. */
public class FixtureInboundProvider implements InboundAdapterProvider {

    @Override
    public List<InboundAdapter> adapters(MessagingHost host) {
        return Arrays.asList(adapter("fixture-inbox"), adapter("Bad Type"), null);
    }

    static InboundAdapter adapter(String type) {
        return new InboundAdapter() {
            @Override public String type() { return type; }
            @Override public String label() { return "Fixture " + type; }
            @Override public List<SettingField> settings() { return List.of(); }

            @Override
            public InboundSession open(AdapterAccount account) {
                return new InboundSession() {
                    @Override public PollOutcome poll() { return PollOutcome.idle(); }
                    @Override public void close() { }
                };
            }
        };
    }
}
