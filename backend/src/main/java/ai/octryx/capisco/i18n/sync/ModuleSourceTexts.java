package ai.octryx.capisco.i18n.sync;

import ai.octryx.capisco.moduleapi.SourceTexts;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.Map;

/**
 * Bridge host -&gt; modules: a module's own texts (e.g. a module's field labels) become English source texts
 * of the language management ({@link TextRegistry#registerSources}). A failure is logged, never handed back: the
 * module's own write has already succeeded and must not be undone by its translation bookkeeping.
 */
@Service
public class ModuleSourceTexts implements SourceTexts {

    private static final Logger log = LoggerFactory.getLogger(ModuleSourceTexts.class);

    private final TextRegistry registry;

    public ModuleSourceTexts(TextRegistry registry) {
        this.registry = registry;
    }

    @Override
    public void register(String ownerType, long ownerId, String ownerName, Map<String, String> englishByKey) {
        try {
            registry.registerSources(ownerType, ownerId, ownerName, englishByKey);
        } catch (RuntimeException e) {
            log.warn("Texts of {} {} ('{}') not registered: {}", ownerType, ownerId, ownerName, e.getMessage());
        }
    }
}
