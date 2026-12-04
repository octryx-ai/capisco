package ai.octryx.capisco.i18n.sync;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.model.TranslationStatus;
import ai.octryx.capisco.i18n.model.TranslationUsage;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import ai.octryx.capisco.i18n.repository.TranslationUsageRepository;
import ai.octryx.capisco.i18n.translate.MachineTranslator;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionTemplate;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * A module's own texts (a module's field labels) as English source texts: written once, a changed stored
 * text renews the source (its translations then show as outdated), and an English text a person wrote in the
 * language management is never overwritten by the module.
 */
class TextRegistrySourcesTest {

    private static final String LABEL = "field.module.demo_signup_v1.x_customer_new.label";
    private static final String DESCRIPTION = "field.module.demo_signup_v1.x_customer_new.description";

    private final List<TranslationEntry> rows = new ArrayList<>();
    private final List<TranslationUsage> used = new ArrayList<>();
    private final TextRegistry registry = new TextRegistry(translations(rows), usages(used), noTranslator(),
            new TransactionTemplate(), new ObjectMapper());

    @Test
    @DisplayName("Stored texts become English sources; a manual English text stays; a changed stored text renews the source")
    void registersSourcesWithoutOverwritingPeople() {
        Map<String, String> texts = new LinkedHashMap<>();
        texts.put(LABEL, "Customer is new");
        texts.put(DESCRIPTION, "Days since the customer signed up.");
        texts.put("field.module.demo_signup_v1.blank.description", "  ");

        assertEquals(2, registry.registerSources("module", 7, "demo_signup_v1", texts));
        assertEquals("Customer is new", value("en", LABEL));
        assertEquals(TranslationStatus.SOURCE, entry("en", LABEL).getStatus());
        assertNull(entry("en", "field.module.demo_signup_v1.blank.description"), "a blank text is no source");

        assertEquals(0, registry.registerSources("module", 7, "demo_signup_v1", texts), "unchanged: nothing written");

        // A person rewrites the English label in the language management ...
        entry("en", LABEL).setTranslationValue("New customer");
        entry("en", LABEL).setStatus(TranslationStatus.MANUAL);
        // ... and the module's description changes.
        texts.put(DESCRIPTION, "Days since the customer signed up. 0 = signed up today.");
        registry.registerSources("module", 7, "demo_signup_v1", texts);

        assertEquals("New customer", value("en", LABEL), "the person's English text is kept");
        assertEquals("Days since the customer signed up. 0 = signed up today.", value("en", DESCRIPTION));
    }

    @Test
    @DisplayName("A text the owner no longer has is no longer used by it")
    void usagesFollowTheOwner() {
        registry.registerSources("module", 7, "demo_signup_v1", Map.of(LABEL, "Customer is new", DESCRIPTION, "d"));
        assertTrue(used.stream().anyMatch(u -> DESCRIPTION.equals(u.getTranslationKey())));

        registry.registerSources("module", 7, "demo_signup_v1", Map.of(LABEL, "Customer is new"));

        assertFalse(used.stream().anyMatch(u -> DESCRIPTION.equals(u.getTranslationKey())));
        assertEquals(1, used.size());
        assertEquals("demo_signup_v1", used.get(0).getOwnerName());
    }

    private TranslationEntry entry(String lang, String key) {
        return rows.stream().filter(e -> lang.equals(e.getLanguageCode()) && key.equals(e.getTranslationKey()))
                .findFirst().orElse(null);
    }

    private String value(String lang, String key) {
        TranslationEntry e = entry(lang, key);
        return e == null ? null : e.getTranslationValue();
    }

    private static MachineTranslator noTranslator() {
        return new MachineTranslator() {
            public boolean available() { return false; }
            public String model() { return "none"; }
            public List<String> translate(List<String> texts, String from, String to, Kind kind) {
                throw new AssertionError("English sources need no machine translation");
            }
        };
    }

    @SuppressWarnings("unchecked")
    private static TranslationRepository translations(List<TranslationEntry> rows) {
        return (TranslationRepository) Proxy.newProxyInstance(TextRegistrySourcesTest.class.getClassLoader(),
                new Class<?>[]{TranslationRepository.class}, (p, m, a) -> switch (m.getName()) {
                    case "findByLanguageCodeAndTranslationKeyIn" -> rows.stream()
                            .filter(e -> a[0].equals(e.getLanguageCode()) && ((Collection<String>) a[1]).contains(e.getTranslationKey()))
                            .toList();
                    case "findByTranslationKey" -> rows.stream().filter(e -> a[0].equals(e.getTranslationKey())).toList();
                    case "saveAll" -> {
                        ((Iterable<TranslationEntry>) a[0]).forEach(e -> { if (rows.stream().noneMatch(x -> x == e)) rows.add(e); });
                        yield rows;
                    }
                    default -> m.getReturnType() == Optional.class ? Optional.empty()
                            : Collection.class.isAssignableFrom(m.getReturnType()) ? List.of() : null;
                });
    }

    @SuppressWarnings("unchecked")
    private static TranslationUsageRepository usages(List<TranslationUsage> used) {
        return (TranslationUsageRepository) Proxy.newProxyInstance(TextRegistrySourcesTest.class.getClassLoader(),
                new Class<?>[]{TranslationUsageRepository.class}, (p, m, a) -> switch (m.getName()) {
                    case "findByOwnerTypeAndOwnerId" -> used.stream()
                            .filter(u -> a[0].equals(u.getOwnerType()) && a[1].equals(u.getOwnerId())).toList();
                    case "deleteByOwner" -> {
                        used.removeIf(u -> a[0].equals(u.getOwnerType()) && a[1].equals(u.getOwnerId()));
                        yield null;
                    }
                    case "saveAll" -> {
                        ((Iterable<TranslationUsage>) a[0]).forEach(used::add);
                        yield used;
                    }
                    default -> m.getReturnType() == boolean.class ? false
                            : Collection.class.isAssignableFrom(m.getReturnType()) ? List.of() : null;
                });
    }
}
