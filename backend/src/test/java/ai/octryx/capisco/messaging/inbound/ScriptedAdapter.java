package ai.octryx.capisco.messaging.inbound;

import ai.octryx.capisco.moduleapi.inbound.AdapterAccount;
import ai.octryx.capisco.moduleapi.inbound.ConnectionCheck;
import ai.octryx.capisco.moduleapi.inbound.InboundAdapter;
import ai.octryx.capisco.moduleapi.inbound.InboundSession;
import ai.octryx.capisco.moduleapi.inbound.PollOutcome;
import ai.octryx.capisco.moduleapi.messaging.SettingField;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

/** A test adapter that counts opens, polls and closes and fails on request. */
class ScriptedAdapter implements InboundAdapter {

    int opens;
    int polls;
    int closes;
    int failOpens;
    int failPolls;
    final List<String> passwordsSeen = new ArrayList<>();

    @Override public String type() { return "scripted"; }

    @Override public String label() { return "Scripted inbox"; }

    @Override
    public List<SettingField> settings() {
        return List.of(SettingField.text("host", "Host", true), SettingField.secret("password", "Password"),
                SettingField.select("folder", "Folder", List.of("INBOX", "Archive"), "INBOX"),
                new SettingField("interval", "Seconds between polls", SettingField.Type.NUMBER, false, List.of(), null,
                        null));
    }

    @Override
    public Duration pollInterval(AdapterAccount account) {
        return account.setting("interval").map(v -> Duration.ofSeconds(Long.parseLong(v))).orElse(pollInterval());
    }

    @Override
    public ConnectionCheck test(AdapterAccount account) {
        return new ConnectionCheck(true, "Connected to " + account.setting("host").orElse("?"),
                List.of("password " + (account.setting("password").orElse("").isEmpty() ? "missing" : "resolved")));
    }

    @Override
    public InboundSession open(AdapterAccount account) {
        opens++;
        if (failOpens > 0) {
            failOpens--;
            throw new IllegalStateException("server unreachable");
        }
        passwordsSeen.add(account.setting("password").orElse(null));
        return new InboundSession() {
            @Override
            public PollOutcome poll() {
                polls++;
                if (failPolls > 0) {
                    failPolls--;
                    throw new IllegalStateException("connection reset");
                }
                int seen = Integer.parseInt(account.cursor("seen").orElse("0"));
                account.saveCursor("seen", String.valueOf(seen + 2));
                return new PollOutcome(2, false, null);
            }

            @Override
            public void close() {
                closes++;
            }
        };
    }
}
