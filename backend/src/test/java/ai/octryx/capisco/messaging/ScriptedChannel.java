package ai.octryx.capisco.messaging;

import ai.octryx.capisco.moduleapi.channel.DeliveryReport;
import ai.octryx.capisco.moduleapi.channel.MessageChannel;
import ai.octryx.capisco.moduleapi.channel.OutboundMessage;
import ai.octryx.capisco.moduleapi.channel.RecipientStatus;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.function.Function;

/** A test channel that answers each send with the next scripted report and records what it was given. */
public class ScriptedChannel implements MessageChannel {

    private final String id;
    private final boolean resendSafe;
    private final Deque<Function<OutboundMessage, DeliveryReport>> script = new ArrayDeque<>();
    public final List<OutboundMessage> sent = new ArrayList<>();

    public ScriptedChannel(String id, boolean resendSafe) {
        this.id = id;
        this.resendSafe = resendSafe;
    }

    public ScriptedChannel next(RecipientStatus status) {
        script.add(m -> DeliveryReport.all(m.recipients(), status, status.name().toLowerCase()));
        return this;
    }

    public ScriptedChannel next(Function<OutboundMessage, DeliveryReport> answer) {
        script.add(answer);
        return this;
    }

    public ScriptedChannel failNext(String error) {
        script.add(m -> {
            throw new IllegalStateException(error);
        });
        return this;
    }

    public void reset() {
        script.clear();
        sent.clear();
    }

    @Override public String id() { return id; }

    @Override public String label() { return "Scripted " + id; }

    @Override public boolean resendSafeAfterInterruption() { return resendSafe; }

    @Override
    public DeliveryReport send(OutboundMessage message) {
        sent.add(message);
        var answer = script.poll();
        if (answer == null) return DeliveryReport.all(message.recipients(), RecipientStatus.ACCEPTED, "ok");
        return answer.apply(message);
    }
}
