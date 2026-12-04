package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.staging.model.StagingBaseline;
import ai.octryx.capisco.staging.repository.StagingBaselineRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;

/**
 * The state this environment's local changes are measured against (see PullGuard): taken after every pull or import -
 * and once at startup when there is none yet, so that work done between a deployment and the first pull is protected
 * too, and a fresh environment's first pull is not refused over its own defaults. One per environment, not per
 * target: an import has no target, and either way it is THIS environment's state that counts.
 */
@Service
public class StagingBaselineService {

    private static final Logger logger = LoggerFactory.getLogger(StagingBaselineService.class);
    private static final long KEY = 0L;

    private final StagingBaselineRepository baselines;
    private final StagingExportService export;
    private final ObjectMapper mapper = new ObjectMapper();

    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;

    public StagingBaselineService(StagingBaselineRepository baselines, StagingExportService export) {
        this.baselines = baselines;
        this.export = export;
    }

    public Optional<StagingBaseline> current() {
        return baselines.findById(KEY);
    }

    /** Hashes of the baseline, or null when there is none (or it cannot be read). */
    public Map<String, String> hashes(Optional<StagingBaseline> baseline) {
        return baseline.map(b -> {
            try {
                return mapper.readValue(b.getHashes(), new TypeReference<Map<String, String>>() { });
            } catch (IOException e) {
                return null; // unreadable counts as none: the guard then asks for force
            }
        }).orElse(null);
    }

    public void take() throws IOException {
        StagingBaseline b = baselines.findById(KEY).orElseGet(StagingBaseline::new);
        b.setTargetId(KEY);
        b.setTakenAt(LocalDateTime.now());
        b.setFormat(StagingExportService.FORMAT);
        b.setHashes(mapper.writeValueAsString(PullGuard.hashes(export.collect().files())));
        baselines.save(b);
    }

    /**
     * After an upgrade that changed the export format: the old hashes compare old text with new text and would call
     * every touched object "changed". They are taken anew - except for what demonstrably WAS changed here since the
     * baseline: pages and workflows whose current version is newer than the baseline keep their old hash, and so stay
     * protected.
     */
    @SuppressWarnings("unchecked")
    void renewForNewFormat(StagingBaseline old) throws IOException {
        Map<String, String> previous = hashes(java.util.Optional.of(old));
        Map<String, String> fresh = new java.util.TreeMap<>(PullGuard.hashes(export.collect().files()));
        java.util.List<String> kept = new java.util.ArrayList<>();
        if (previous != null && old.getTakenAt() != null) {
            java.sql.Timestamp since = java.sql.Timestamp.valueOf(old.getTakenAt());
            for (Object uuid : entityManager.createNativeQuery(
                    "SELECT p.uuid FROM appbuilder_page p JOIN appbuilder_page_version v "
                            + "ON v.page_id = p.id AND v.version = p.active_version "
                            + "WHERE greatest(v.created_at, coalesce(v.published_at, v.created_at), "
                            + "coalesce(p.published_at, v.created_at)) > :since")
                    .setParameter("since", since).getResultList()) {
                keep("pages/layout/" + uuid + ".json", previous, fresh, kept);
            }
            for (Object uuid : entityManager.createNativeQuery(
                    "SELECT w.uuid FROM workflows w JOIN workflow_versions v "
                            + "ON v.workflow_id = w.id AND v.version = w.current_version "
                            + "WHERE v.created_at > :since")
                    .setParameter("since", since).getResultList()) {
                keep("workflows/graph/" + uuid + ".json", previous, fresh, kept);
            }
        }
        Integer formerFormat = old.getFormat();
        old.setTakenAt(LocalDateTime.now());
        old.setFormat(StagingExportService.FORMAT);
        old.setHashes(mapper.writeValueAsString(fresh));
        baselines.save(old);
        logger.warn("Staging baseline renewed for export format {} (was {}); still marked as changed here: {}",
                StagingExportService.FORMAT, formerFormat, kept);
    }

    private static void keep(String path, Map<String, String> previous, Map<String, String> fresh,
                             java.util.List<String> kept) {
        if (!fresh.containsKey(path)) return;
        // the old hash if there was one, otherwise a value nothing equals
        fresh.put(path, previous.getOrDefault(path, "changed-before-format-upgrade"));
        kept.add(path);
    }

    /** After the stable-id backfill: ids it adds would otherwise all count as local changes. */
    @EventListener(ApplicationReadyEvent.class)
    @Order(Ordered.LOWEST_PRECEDENCE)
    @org.springframework.transaction.annotation.Transactional
    public void takeIfMissing() {
        try {
            var existing = baselines.findById(KEY);
            if (existing.isEmpty()) {
                take();
                logger.info("Staging baseline taken at startup (none existed)");
            } else if (!Integer.valueOf(StagingExportService.FORMAT).equals(existing.get().getFormat())) {
                renewForNewFormat(existing.get());
            }
        } catch (Exception e) {
            // Without it the guard is only stricter (every change needs force), never laxer.
            logger.warn("Staging baseline not taken at startup: {}", e.getMessage());
        }
    }
}
