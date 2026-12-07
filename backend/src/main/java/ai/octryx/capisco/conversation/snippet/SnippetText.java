package ai.octryx.capisco.conversation.snippet;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.model.ConversationParticipant;
import ai.octryx.capisco.conversation.model.ParticipantRole;
import ai.octryx.capisco.conversation.service.ConversationException;
import ai.octryx.capisco.conversation.service.OpenConversation;

import java.time.Clock;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Placeholders of snippets, written {@code {{name}}}: the conversation's reference and subject, the requester's name
 * and address, the writer's name and address, today's date, {@code prompt.<name>} for values asked on insert and
 * {@code record.<field>} for a record field of the object the conversation is about (empty when it has none).
 */
public final class SnippetText {

    static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{\\s*([a-z][a-z0-9_.]{0,60})\\s*}}");
    public static final List<String> FIXED = List.of("conversation.reference", "conversation.subject", "requester.name",
            "requester.address", "me.name", "me.address", "today");

    static final Pattern RECORD = Pattern.compile("record\\.[a-z0-9_]{1,60}");

    private SnippetText() {
    }

    /** Refuses a text with a placeholder that is neither fixed nor one of its prompts. */
    static void check(String body, List<String> prompts) {
        Matcher m = PLACEHOLDER.matcher(body);
        while (m.find()) {
            String name = m.group(1);
            boolean known = FIXED.contains(name) || (name.startsWith("prompt.") && prompts.contains(name.substring(7)))
                    || RECORD.matcher(name).matches();
            if (!known) throw ConversationException.invalid("snippet.placeholder", "Unknown placeholder {{" + name + "}}");
        }
    }

    static Map<String, String> values(OpenConversation open, ConversationViewer viewer, Map<String, String> asked,
                                      List<String> prompts, Clock clock) {
        Map<String, String> out = new HashMap<>();
        out.put("conversation.reference", open.conversation().getPublicRef());
        out.put("conversation.subject", Objects.toString(open.conversation().getSubject(), ""));
        Optional<ConversationParticipant> requester = open.participants().stream()
                .filter(p -> p.getRole() == ParticipantRole.REQUESTER).findFirst()
                .or(() -> open.participants().stream().filter(ConversationParticipant::isExternal).findFirst());
        out.put("requester.name", requester.map(p -> p.getDisplayName() != null ? p.getDisplayName() : p.getAddress()).orElse(""));
        out.put("requester.address", requester.map(ConversationParticipant::getAddress).orElse(""));
        out.put("me.name", Objects.toString(viewer.username(), ""));
        out.put("me.address", Objects.toString(viewer.address(), ""));
        out.put("today", LocalDate.now(clock).toString());
        for (String p : prompts) {
            String value = asked.get(p);
            if (value == null || value.isBlank()) throw ConversationException.invalid("snippet.prompt", "Fill in " + p);
            out.put("prompt." + p, value.strip());
        }
        return out;
    }

    static String fill(String body, Map<String, String> values) {
        Matcher m = PLACEHOLDER.matcher(body);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            String value = values.get(m.group(1));
            if (value == null && RECORD.matcher(m.group(1)).matches()) value = "";
            if (value == null) throw ConversationException.invalid("snippet.placeholder", "Unknown placeholder {{" + m.group(1) + "}}");
            m.appendReplacement(out, Matcher.quoteReplacement(value));
        }
        m.appendTail(out);
        return out.toString();
    }
}
