package ai.octryx.capisco.help;

import ai.octryx.capisco.i18n.model.TranslationStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/**
 * Pages published before help texts went to the language management have no keys yet: on start, the published
 * English of every such page is registered once (as if it had just been published), so the language
 * synchronisation translates it. A page that has keys is left alone - running this again changes nothing.
 */
@Component
public class HelpSourceBackfill implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(HelpSourceBackfill.class);

    private final HelpPageRepository pages;
    private final HelpPageContentRepository contents;
    private final HelpTranslations translations;

    public HelpSourceBackfill(HelpPageRepository pages, HelpPageContentRepository contents, HelpTranslations translations) {
        this.pages = pages;
        this.contents = contents;
        this.translations = translations;
    }

    @Override
    public void run(ApplicationArguments args) {
        int registered = 0;
        try {
            for (HelpPage page : pages.findByPublishedRevisionIsNotNull()) {
                if (!translations.keys(page.getId()).isEmpty()) continue;
                for (HelpPageContent c : contents.findByPageId(page.getId())) {
                    if (!TranslationStatus.SOURCE_LANGUAGE.equals(c.getLanguageCode()) || !c.isPublished()) continue;
                    translations.register(page, null, null, c.readerTitle(), c.getPublishedHtml());
                    registered++;
                }
            }
        } catch (RuntimeException e) {
            // Never stops the start: the next publish of a page registers it anyway.
            log.warn("Help texts not registered for the language management: {}", e.getMessage());
        }
        if (registered > 0) log.info("Help texts: {} published pages registered for the language management", registered);
    }
}
