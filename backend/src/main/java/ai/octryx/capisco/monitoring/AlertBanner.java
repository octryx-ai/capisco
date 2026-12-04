package ai.octryx.capisco.monitoring;

import ai.octryx.capisco.banner.*;
import ai.octryx.capisco.i18n.model.TranslationEntry;
import ai.octryx.capisco.i18n.model.Language;
import ai.octryx.capisco.i18n.repository.LanguageRepository;
import ai.octryx.capisco.i18n.repository.TranslationRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

/**
 * The admin header banner while monitoring alerts fire: one poller-owned platform banner with count and titles in every active language.
 * Switched off when nothing fires; tenant users get their alerts through the bell instead.
 */
@Component
public class AlertBanner {

    static final String UUID = "00000000-0000-4000-a000-00006d6f6e69";

    private final PlatformBannerRepository banners;
    private final PlatformBannerTextRepository texts;
    private final PlatformBannerDismissalRepository dismissals;
    private final AlertTexts words;
    private final LanguageRepository languages;
    private final String link;
    private final boolean enabled;
    private Set<String> shown = null;

    public AlertBanner(PlatformBannerRepository banners, PlatformBannerTextRepository texts, PlatformBannerDismissalRepository dismissals,
                       TranslationRepository translations, LanguageRepository languages, @Value("${app.monitoring.alerts.admin-link:/}") String link,
                       @Value("${app.monitoring.alerts.banner:true}") boolean enabled) {
        this.banners = banners;
        this.texts = texts;
        this.dismissals = dismissals;
        this.words = new AlertTexts((lang, key) -> translations.findByLanguageCodeAndNamespaceAndTranslationKey(lang, "translation", key)
                .map(TranslationEntry::getTranslationValue).filter(v -> !v.isBlank()));
        this.languages = languages;
        this.link = link;
        this.enabled = enabled;
    }

    /** firing = what fires now (platform view), with the tenant names already resolved per alert. */
    @Transactional
    public synchronized void sync(List<MonitoringAlert> firing, Map<String, String> tenantNames) {
        if (!enabled) return;
        var fingerprints = new TreeSet<String>();
        firing.forEach(a -> fingerprints.add(a.getFingerprint()));
        if (fingerprints.equals(shown)) return;
        PlatformBanner banner = banners.findByUuid(UUID).orElse(null);
        if (firing.isEmpty()) {
            if (banner != null && banner.isEnabled()) {
                banner.setEnabled(false);
                banner.setUpdatedAt(Instant.now());
                banners.save(banner);
            }
            shown = fingerprints;
            return;
        }
        boolean fresh = banner == null;
        if (fresh) {
            banner = new PlatformBanner();
            banner.setUuid(UUID);
            banner.setCreatedBy("monitoring");
            banner.setRoles(BannerRules.joinRoles(List.of("ADMIN")));
        }
        banner.setKind(BannerKind.WARNING);
        banner.setDismissible(true);
        banner.setEnabled(true);
        banner.setStartsAt(null);
        banner.setEndsAt(null);
        banner.setApplicationId(null);
        banner.setLinkUrl(link == null || link.isBlank() ? null : link);
        banner.setUpdatedAt(Instant.now());
        banner.setUpdatedBy("monitoring");
        banner = banners.saveAndFlush(banner);
        var stored = new HashMap<String, PlatformBannerText>();
        for (PlatformBannerText t : texts.findByBannerId(banner.getId())) stored.put(t.getLanguageCode(), t);
        var sorted = new ArrayList<>(firing);
        sorted.sort(Comparator.comparing(MonitoringAlert::getAlertname).thenComparing(a -> String.valueOf(a.getTenantKey())));
        for (String lang : languages()) {
            String title = words.text(lang, "monitoring.banner.title", Map.of("count", String.valueOf(firing.size())),
                    "Monitoring: {{count}} alert(s) active");
            var lines = new ArrayList<String>();
            for (MonitoringAlert a : sorted) {
                var params = AlertTexts.params(a.getAlertname(), labels(a), tenantNames.get(a.getTenantKey()));
                lines.add(words.text(lang, AlertTexts.titleKey(a.getAlertname()), params, AlertTexts.defaultTitle(params)));
            }
            String message = String.join(" · ", new LinkedHashSet<>(lines));
            PlatformBannerText t = stored.get(lang);
            if (t == null) {
                t = new PlatformBannerText();
                t.setBannerId(banner.getId());
                t.setLanguageCode(lang);
                t.setCreatedBy("monitoring");
            } else {
                t.setRevision(t.getRevision() + 1);
                t.setUpdatedAt(Instant.now());
                t.setUpdatedBy("monitoring");
            }
            t.setTitle(cut(title, PlatformBannerText.MAX_TITLE));
            t.setMessage(cut(message, PlatformBannerText.MAX_MESSAGE));
            texts.save(t);
        }
        // a new alert: shown again to whoever closed the banner for the earlier ones
        if (!fresh && shown != null && !shown.containsAll(fingerprints)) dismissals.deleteByBannerId(banner.getId());
        shown = fingerprints;
    }

    /**
     * The languages the banner is written in: English (the source, always) and every language active in the
     * installation - an operator who adds one in the i18n module gets the banner in it on the next change.
     */
    List<String> languages() {
        var out = new LinkedHashSet<String>();
        out.add("en");
        try {
            for (Language l : languages.findByActiveTrue()) {
                String code = l.getLanguageCode();
                if (code != null && !code.isBlank()) out.add(code.trim());
            }
        } catch (RuntimeException e) {
            // the language table cannot be read: English only, never no banner
        }
        return List.copyOf(out);
    }

    private static Map<String, String> labels(MonitoringAlert a) {
        try {
            var node = new com.fasterxml.jackson.databind.ObjectMapper().readTree(a.getLabelsJson() == null ? "{}" : a.getLabelsJson());
            var out = new HashMap<String, String>();
            node.fields().forEachRemaining(e -> out.put(e.getKey(), e.getValue().asText()));
            return out;
        } catch (Exception e) {
            return Map.of();
        }
    }

    private static String cut(String s, int max) {
        return s == null || s.length() <= max ? s : s.substring(0, max - 1) + "…";
    }
}
