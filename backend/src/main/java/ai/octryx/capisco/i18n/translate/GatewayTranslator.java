package ai.octryx.capisco.i18n.translate;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.assistant.AssistantGateway;
import ai.octryx.capisco.assistant.AssistantSettings;
import ai.octryx.capisco.i18n.model.GlossaryEntry;
import ai.octryx.capisco.i18n.repository.GlossaryRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * The machine translator on the platform's approved language model route (the assistant gateway, model alias
 * configurable via APP_I18N_TRANSLATOR_MODEL). Texts go in batches as a JSON array and come back as a JSON array in the
 * same order.
 */
@Component
public class GatewayTranslator implements MachineTranslator {

    private static final Logger log = LoggerFactory.getLogger(GatewayTranslator.class);
    static final int BATCH = 40;
    /** Help paragraphs are long: a batch also ends at this many characters, so the answer fits the token limit. */
    static final int BATCH_CHARS = 6000;

    private final AssistantGateway gateway;
    private final AssistantSettings settings;
    private final GlossaryRepository glossary;
    private final ObjectMapper mapper;
    private final String model;

    public GatewayTranslator(AssistantGateway gateway, AssistantSettings settings, GlossaryRepository glossary,
                           ObjectMapper mapper, @Value("${APP_I18N_TRANSLATOR_MODEL:default}") String model) {
        this.gateway = gateway;
        this.settings = settings;
        this.glossary = glossary;
        this.mapper = mapper;
        this.model = model;
    }

    @Override
    public boolean available() {
        return settings.enabled() && settings.dataRouteApproved();
    }

    @Override
    public String model() {
        return model;
    }

    @Override
    public List<String> translate(List<String> texts, String from, String to, Kind kind) throws InterruptedException {
        List<String> out = new ArrayList<>(texts.size());
        String instruction = instruction(from, to, kind);
        for (List<String> batch : batches(texts)) out.addAll(batch(batch, instruction, kind));
        return out;
    }

    /** Consecutive slices of at most {@link #BATCH} texts and {@link #BATCH_CHARS} characters (a longer text alone). */
    static List<List<String>> batches(List<String> texts) {
        List<List<String>> out = new ArrayList<>();
        int start = 0;
        while (start < texts.size()) {
            int end = start;
            int chars = 0;
            while (end < texts.size() && end - start < BATCH) {
                int length = texts.get(end) == null ? 0 : texts.get(end).length();
                if (end > start && chars + length > BATCH_CHARS) break;
                chars += length;
                end++;
            }
            out.add(texts.subList(start, end));
            start = end;
        }
        return out;
    }

    private List<String> batch(List<String> batch, String instruction, Kind kind) throws InterruptedException {
        List<String> result = new ArrayList<>(batch.size());
        try {
            String answer = gateway.completeText(model, List.of(
                    Map.of("role", "system", "content", instruction),
                    Map.of("role", "user", "content", mapper.writeValueAsString(batch))), 7000, 0.1);
            JsonNode array = mapper.readTree(stripFence(answer));
            if (!array.isArray() || array.size() != batch.size()) {
                log.warn("Machine translation: answer with {} entries for {} texts - batch skipped",
                        array.isArray() ? array.size() : -1, batch.size());
                for (int i = 0; i < batch.size(); i++) result.add(null);
                return result;
            }
            for (int i = 0; i < batch.size(); i++) {
                String translated = array.get(i).asText(null);
                result.add(fits(kind, batch.get(i), translated) ? clean(translated) : null);
            }
        } catch (InterruptedException e) {
            throw e;
        } catch (Exception failed) {
            log.warn("Machine translation batch failed: {}", failed.getMessage());
            for (int i = 0; i < batch.size(); i++) result.add(null);
        }
        return result;
    }

    /** A field label has no placeholders to keep; every other kind must keep them exactly, help also their order. */
    static boolean fits(Kind kind, String source, String translated) {
        if (kind == Kind.FIELD_NAME) return translated != null && !translated.isBlank();
        if (!Placeholders.same(source, translated)) return false;
        return kind != Kind.HELP || TextSegments.fits(source, translated);
    }

    private String instruction(String from, String to, Kind kind) {
        StringBuilder s = new StringBuilder();
        s.append("You translate texts of a business application (pages, dashboards, workflows, reports) from ")
                .append(name(from)).append(" to ").append(name(to)).append(".\n");
        switch (kind) {
            case FIELD_NAME -> s.append("The input are technical field or column names (snake_case, camelCase). For each, write a short, ")
                    .append("readable column label in ").append(name(to)).append(" (sentence case, ")
                    .append("2-5 words, keep abbreviations like IP, EUR, ID).\n");
            case CONTENT -> s.append("The input are user-facing report texts. Translate faithfully and completely, keep numbers, ")
                    .append("amounts, dates, codes and references like (A12) unchanged. A text that already is in the target ")
                    .append("language is returned unchanged.\n");
            case HELP -> s.append("The input are paragraphs, headings and list items of the application's help pages (user ")
                    .append("documentation). Translate each completely and naturally, as documentation is written in ")
                    .append(name(to)).append("; address the reader formally where the language distinguishes (German: Sie). ")
                    .append("The markers {{1}}, {{2}}, ... show where formatting (bold, a link, inline code, a line break) ")
                    .append("begins or ends: keep every marker exactly once and in the same ascending order, around the ")
                    .append("words that correspond, and put no words where the source has none between two markers.\n");
            default -> s.append("The input are user interface texts (labels, buttons, hints, messages). Keep them as short as the ")
                    .append("source; a label stays a label.\n");
        }
        s.append("Rules: keep every placeholder exactly as it is: {{name}}, {name}, ${name}, %s, and HTML tags. ")
                .append("Keep product names, codes and abbreviations (IP, EUR, Capisco). ")
                .append("Answer ONLY with a JSON array of strings: same number of entries, same order as the input.\n");
        List<GlossaryEntry> terms = glossary.findByLanguageCodeOrderByTermAsc(to);
        if (!terms.isEmpty()) {
            s.append("Glossary (always use these translations):\n");
            for (GlossaryEntry g : terms) s.append("- ").append(g.getTerm()).append(" -> ").append(g.getTranslation()).append('\n');
        }
        return s.toString();
    }

    private static String name(String code) {
        if ("auto".equals(code)) return "the language it is written in";
        String display = Locale.forLanguageTag(code).getDisplayLanguage(Locale.ENGLISH);
        return display.isBlank() ? code : display + " (" + code + ")";
    }

    private static String stripFence(String answer) {
        String t = answer == null ? "" : answer.trim();
        if (t.startsWith("```")) {
            int first = t.indexOf('\n');
            int last = t.lastIndexOf("```");
            if (first > 0 && last > first) t = t.substring(first + 1, last).trim();
        }
        return t;
    }

    private static String clean(String text) {
        return text == null ? null : text.strip();
    }
}
