package ai.octryx.capisco.script.service;

import ai.octryx.capisco.script.model.Script;
import ai.octryx.capisco.script.model.ScriptVersion;
import ai.octryx.capisco.script.repository.ScriptRepository;
import ai.octryx.capisco.script.repository.ScriptVersionRepository;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Optional;

/** Version lifecycle of a script: draft, publish, activate, compare. */
@Service
public class ScriptVersionService {

    private final ScriptRepository scriptRepository;
    private final ScriptVersionRepository scriptVersionRepository;

    public ScriptVersionService(ScriptRepository scriptRepository, ScriptVersionRepository scriptVersionRepository) {
        this.scriptRepository = scriptRepository;
        this.scriptVersionRepository = scriptVersionRepository;
    }

    /** Updates the existing draft or creates a new draft version. */
    @Transactional
    public ScriptVersion createScriptVersion(Long scriptId, String content, String comment) {
        String currentUser = currentUsername();
        Script script = requireScript(scriptId);

        Optional<ScriptVersion> draftOpt = scriptVersionRepository.findByScriptIdAndDraftTrue(scriptId);
        if (draftOpt.isPresent()) {
            ScriptVersion draft = draftOpt.get();
            draft.setContent(content);
            if (comment != null && !comment.isEmpty()) {
                draft.setComment(comment);
            }
            touch(script, currentUser);
            scriptRepository.save(script);
            return scriptVersionRepository.save(draft);
        }

        int nextVersionNumber = scriptVersionRepository.findLatestVersion(scriptId)
                .map(v -> v.getVersionNumber() + 1)
                .orElse(1);

        ScriptVersion version = new ScriptVersion();
        version.setScriptId(scriptId);
        version.setVersionNumber(nextVersionNumber);
        version.setContent(content);
        version.setComment(comment != null && !comment.isEmpty() ? comment : "Draft version " + nextVersionNumber);
        version.setDraft(true);
        version.setCreatedBy(currentUser);
        ScriptVersion savedVersion = scriptVersionRepository.save(version);

        touch(script, currentUser);
        script.setDraftVersion(nextVersionNumber);
        scriptRepository.save(script);
        return savedVersion;
    }

    /** Makes the draft immutable and the script's current version. */
    @Transactional
    public ScriptVersion publishDraftVersion(Long scriptId) {
        String currentUser = currentUsername();
        Script script = requireScript(scriptId);
        ScriptVersion draft = scriptVersionRepository.findByScriptIdAndDraftTrue(scriptId)
                .orElseThrow(() -> new IllegalArgumentException("No draft version found for script with ID: " + scriptId));

        draft.setDraft(false);
        ScriptVersion published = scriptVersionRepository.save(draft);

        script.setCurrentVersion(published.getVersionNumber());
        script.setDraftVersion(null);
        touch(script, currentUser);
        scriptRepository.save(script);
        return published;
    }

    /** Activates a published version; only one version is active at a time. */
    @Transactional
    public ScriptVersion setActiveVersion(Long scriptId, Integer versionNumber) {
        String currentUser = currentUsername();
        Script script = requireScript(scriptId);

        scriptVersionRepository.findByScriptIdAndActiveTrue(scriptId).ifPresent(current -> {
            current.setActive(false);
            scriptVersionRepository.save(current);
        });

        ScriptVersion toActivate = scriptVersionRepository.findByScriptIdAndVersionNumber(scriptId, versionNumber)
                .orElseThrow(() -> new IllegalArgumentException(
                        "Version " + versionNumber + " not found for script with ID: " + scriptId));
        if (toActivate.isDraft()) {
            throw new IllegalArgumentException("Cannot set a draft version as active. Publish the version first.");
        }
        toActivate.setActive(true);
        ScriptVersion activated = scriptVersionRepository.save(toActivate);

        script.setActiveVersion(activated.getVersionNumber());
        touch(script, currentUser);
        scriptRepository.save(script);
        return activated;
    }

    /** Returns both contents side by side; there is no real diff algorithm. */
    public String compareVersions(Long scriptId, Long sourceVersionId, Long targetVersionId) {
        ScriptVersion source = scriptVersionRepository.findById(sourceVersionId)
                .orElseThrow(() -> new IllegalArgumentException("Source version not found with ID: " + sourceVersionId));
        ScriptVersion target = scriptVersionRepository.findById(targetVersionId)
                .orElseThrow(() -> new IllegalArgumentException("Target version not found with ID: " + targetVersionId));
        if (!source.getScriptId().equals(scriptId) || !target.getScriptId().equals(scriptId)) {
            throw new IllegalArgumentException("Both versions must belong to the script with ID: " + scriptId);
        }
        return "Source version (" + source.getVersionNumber() + "): " + source.getContent()
                + "\n\nTarget version (" + target.getVersionNumber() + "): " + target.getContent();
    }

    private Script requireScript(Long scriptId) {
        return scriptRepository.findById(scriptId)
                .orElseThrow(() -> new IllegalArgumentException("Script not found with ID: " + scriptId));
    }

    private static void touch(Script script, String user) {
        script.setUpdatedBy(user);
        script.setUpdatedAt(LocalDateTime.now());
    }

    static String currentUsername() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.isAuthenticated() ? authentication.getName() : "system";
    }
}
