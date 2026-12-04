package ai.octryx.capisco.banner;

import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.i18n.service.ContentLanguages;
import ai.octryx.capisco.tenant.TenantContextService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Banners: what a user sees, and what an administrator maintains.
 * The rules themselves are in {@link BannerRules}; this class loads and saves.
 */
@Service
public class BannerService {

    private final PlatformBannerRepository banners;
    private final PlatformBannerTextRepository texts;
    private final PlatformBannerDismissalRepository dismissals;
    private final ApplicationRepository applications;
    private final ApplicationAccessService applicationAccess;
    private final ContentLanguages languages;
    private final TenantContextService currentUser;
    private final AuditTrailService audit;
    private final Clock clock;

    @Autowired
    public BannerService(PlatformBannerRepository banners,
                         PlatformBannerTextRepository texts,
                         PlatformBannerDismissalRepository dismissals,
                         ApplicationRepository applications,
                         ApplicationAccessService applicationAccess,
                         ContentLanguages languages,
                         TenantContextService currentUser,
                         AuditTrailService audit) {
        this(banners, texts, dismissals, applications, applicationAccess, languages, currentUser, audit, Clock.systemUTC());
    }

    /** With a fixed clock for tests. */
    BannerService(PlatformBannerRepository banners,
                  PlatformBannerTextRepository texts,
                  PlatformBannerDismissalRepository dismissals,
                  ApplicationRepository applications,
                  ApplicationAccessService applicationAccess,
                  ContentLanguages languages,
                  TenantContextService currentUser,
                  AuditTrailService audit,
                  Clock clock) {
        this.banners = banners;
        this.texts = texts;
        this.dismissals = dismissals;
        this.applications = applications;
        this.applicationAccess = applicationAccess;
        this.languages = languages;
        this.currentUser = currentUser;
        this.audit = audit;
        this.clock = clock;
    }

    // ------------------------------------------------------------------ For every user

    /** The banners for the current user at the place they are (applicationId may be null). */
    @Transactional(readOnly = true)
    public List<BannerApi.ActiveBanner> activeBanners(String lang, String acceptLanguage, Long applicationId) {
        Instant now = clock.instant();
        Set<String> roles = applicationAccess.currentRoles();
        Set<Long> dismissed = new HashSet<>(dismissals.findBannerIdsByUsername(currentUser.getCurrentUsername()));

        List<PlatformBanner> shown = new ArrayList<>();
        for (PlatformBanner banner : banners.findByEnabledTrue()) {
            if (!BannerRules.isLive(banner, now)) continue;
            if (!BannerRules.addresses(banner, applicationId, roles)) continue;
            if (banner.isDismissible() && dismissed.contains(banner.getId())) continue;
            if (!applicationAccess.canSeeApplication(banner.getApplicationId())) continue;
            shown.add(banner);
        }
        shown.sort(BannerRules.SCREEN_ORDER);

        ContentLanguages.Choice choice = languages.choose(lang, acceptLanguage);
        Map<Long, Map<String, PlatformBannerText>> textsByBanner = textsOf(shown);
        List<BannerApi.ActiveBanner> result = new ArrayList<>();
        for (PlatformBanner banner : shown) {
            var picked = ContentLanguages.pick(textsByBanner.getOrDefault(banner.getId(), Map.of()), choice);
            if (picked == null) continue; // a banner without any text has nothing to say
            result.add(new BannerApi.ActiveBanner(banner.getUuid(), banner.getKind(), banner.isDismissible(),
                    picked.value().getTitle(), picked.value().getMessage(), banner.getLinkUrl(),
                    banner.getEndsAt(), picked.fallback()));
        }
        return result;
    }

    /** The current user closes a banner. Closing twice is fine. */
    @Transactional
    public void dismiss(String uuid) {
        PlatformBanner banner = banners.findByUuid(uuid).orElseThrow(BannerException::notFound);
        if (!banner.isDismissible()) {
            throw new BannerException(HttpStatus.CONFLICT, "NOT_DISMISSIBLE", "This banner cannot be closed", null);
        }
        String username = currentUser.getCurrentUsername();
        if (dismissals.existsByBannerIdAndUsername(banner.getId(), username)) return;
        PlatformBannerDismissal dismissal = new PlatformBannerDismissal();
        dismissal.setBannerId(banner.getId());
        dismissal.setUsername(username);
        try {
            dismissals.saveAndFlush(dismissal);
        } catch (DataIntegrityViolationException alreadyThere) {
            // the same user closed it in a second tab at the same moment - nothing to do
        }
    }

    // ------------------------------------------------------------------ Administration

    @Transactional(readOnly = true)
    public List<BannerApi.BannerView> list() {
        List<PlatformBanner> all = banners.findAllByOrderByCreatedAtDesc();
        Map<Long, Map<String, PlatformBannerText>> textsByBanner = textsOf(all);
        List<BannerApi.BannerView> views = new ArrayList<>();
        for (PlatformBanner banner : all) views.add(view(banner, textsByBanner.getOrDefault(banner.getId(), Map.of())));
        return views;
    }

    @Transactional(readOnly = true)
    public BannerApi.BannerView get(String uuid) {
        PlatformBanner banner = banners.findByUuid(uuid).orElseThrow(BannerException::notFound);
        return view(banner, textsOf(List.of(banner)).getOrDefault(banner.getId(), Map.of()));
    }

    @Transactional
    public BannerApi.BannerView create(BannerApi.BannerRequest request) {
        Map<String, BannerApi.Text> cleanTexts = BannerRules.validate(request, languages.current());
        checkApplication(request.applicationId());
        PlatformBanner banner = new PlatformBanner();
        banner.setCreatedBy(currentUser.getCurrentUsername());
        apply(banner, request);
        banner = banners.saveAndFlush(banner);
        saveTexts(banner, cleanTexts);
        audit.record("CREATE", "PLATFORM_BANNER", banner.getUuid(), "Created " + banner.getKind() + " banner");
        return get(banner.getUuid());
    }

    @Transactional
    public BannerApi.BannerView update(String uuid, BannerApi.BannerRequest request) {
        Map<String, BannerApi.Text> cleanTexts = BannerRules.validate(request, languages.current());
        if (request.revision() == null) throw BannerException.invalid("revision is required");
        PlatformBanner banner = banners.lockByUuid(uuid).orElseThrow(BannerException::notFound);
        if (banner.getRevision() != request.revision()) throw BannerException.staleRevision(banner.getRevision());
        checkApplication(request.applicationId());
        apply(banner, request);
        banner.setRevision(banner.getRevision() + 1);
        banner.setUpdatedAt(clock.instant());
        banner.setUpdatedBy(currentUser.getCurrentUsername());
        banners.saveAndFlush(banner);
        saveTexts(banner, cleanTexts);
        audit.record("UPDATE", "PLATFORM_BANNER", uuid, "Updated banner to revision " + banner.getRevision());
        return get(uuid);
    }

    @Transactional
    public void delete(String uuid) {
        PlatformBanner banner = banners.lockByUuid(uuid).orElseThrow(BannerException::notFound);
        dismissals.deleteByBannerId(banner.getId());
        texts.deleteByBannerId(banner.getId());
        banners.delete(banner);
        audit.record("DELETE", "PLATFORM_BANNER", uuid, "Deleted " + banner.getKind() + " banner");
    }

    /** "Show again": every user who closed the banner gets it back. */
    @Transactional
    public void resetDismissals(String uuid) {
        PlatformBanner banner = banners.findByUuid(uuid).orElseThrow(BannerException::notFound);
        int removed = dismissals.deleteByBannerId(banner.getId());
        audit.record("RESET_DISMISSALS", "PLATFORM_BANNER", uuid, "Banner shown again to " + removed + " user(s)");
    }

    // ------------------------------------------------------------------ Helpers

    private void apply(PlatformBanner banner, BannerApi.BannerRequest request) {
        banner.setKind(request.kind());
        banner.setDismissible(BannerRules.effectiveDismissible(request.kind(), request.dismissible()));
        banner.setStartsAt(request.startsAt());
        banner.setEndsAt(request.endsAt());
        banner.setEnabled(request.enabled() == null || request.enabled());
        banner.setApplicationId(request.applicationId());
        banner.setRoles(BannerRules.joinRoles(BannerRules.normalizeRoles(request.roles())));
        banner.setLinkUrl(request.linkUrl() == null || request.linkUrl().isBlank() ? null : request.linkUrl().trim());
    }

    private void checkApplication(Long applicationId) {
        if (applicationId != null && !applications.existsById(applicationId)) {
            throw BannerException.invalid("Unknown application: " + applicationId);
        }
    }

    /** Writes the texts: changed rows are updated, missing languages removed, new ones added. */
    private void saveTexts(PlatformBanner banner, Map<String, BannerApi.Text> wanted) {
        String username = currentUser.getCurrentUsername();
        Map<String, PlatformBannerText> stored = new HashMap<>();
        for (PlatformBannerText text : texts.findByBannerId(banner.getId())) stored.put(text.getLanguageCode(), text);
        for (var entry : stored.entrySet()) {
            if (!wanted.containsKey(entry.getKey())) texts.delete(entry.getValue());
        }
        for (var entry : wanted.entrySet()) {
            PlatformBannerText text = stored.get(entry.getKey());
            if (text == null) {
                text = new PlatformBannerText();
                text.setBannerId(banner.getId());
                text.setLanguageCode(entry.getKey());
                text.setCreatedBy(username);
            } else if (entry.getValue().title().equals(text.getTitle())
                    && java.util.Objects.equals(entry.getValue().message(), text.getMessage())) {
                continue; // unchanged
            } else {
                text.setRevision(text.getRevision() + 1);
                text.setUpdatedAt(clock.instant());
                text.setUpdatedBy(username);
            }
            text.setTitle(entry.getValue().title());
            text.setMessage(entry.getValue().message());
            texts.save(text);
        }
        texts.flush();
    }

    private Map<Long, Map<String, PlatformBannerText>> textsOf(List<PlatformBanner> list) {
        Map<Long, Map<String, PlatformBannerText>> result = new HashMap<>();
        if (list.isEmpty()) return result;
        List<Long> ids = list.stream().map(PlatformBanner::getId).toList();
        for (PlatformBannerText text : texts.findByBannerIdIn(ids)) {
            result.computeIfAbsent(text.getBannerId(), id -> new LinkedHashMap<>()).put(text.getLanguageCode(), text);
        }
        return result;
    }

    private BannerApi.BannerView view(PlatformBanner banner, Map<String, PlatformBannerText> bannerTexts) {
        Map<String, BannerApi.Text> out = new LinkedHashMap<>();
        for (var entry : bannerTexts.entrySet()) {
            out.put(entry.getKey(), new BannerApi.Text(entry.getValue().getTitle(), entry.getValue().getMessage()));
        }
        return new BannerApi.BannerView(banner.getUuid(), banner.getKind(), banner.isDismissible(),
                banner.getStartsAt(), banner.getEndsAt(), banner.isEnabled(), banner.getApplicationId(),
                BannerRules.splitRoles(banner.getRoles()), banner.getLinkUrl(), out,
                BannerRules.status(banner, clock.instant()), dismissals.countByBannerId(banner.getId()),
                banner.getRevision(), banner.getCreatedAt(), banner.getCreatedBy(),
                banner.getUpdatedAt(), banner.getUpdatedBy());
    }
}
