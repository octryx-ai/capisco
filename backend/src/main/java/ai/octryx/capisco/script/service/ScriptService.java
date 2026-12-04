package ai.octryx.capisco.script.service;

import ai.octryx.capisco.script.dto.ScriptRequest;
import ai.octryx.capisco.script.model.Script;
import ai.octryx.capisco.script.model.ScriptVersion;
import ai.octryx.capisco.script.repository.ScriptRepository;
import ai.octryx.capisco.script.repository.ScriptVersionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Script CRUD and lookups; version lifecycle is delegated to {@link ScriptVersionService}. */
@Service
public class ScriptService {

    private static final Logger logger = LoggerFactory.getLogger(ScriptService.class);

    @Autowired
    private ScriptRepository scriptRepository;

    @Autowired
    private ScriptVersionRepository scriptVersionRepository;

    @Autowired
    private ScriptVersionService scriptVersionService;

    @Autowired
    private ScriptExecutionService scriptExecutionService;

    public List<Script> getAllScripts(Long folderId) {
        return folderId != null ? scriptRepository.findByFolderId(folderId) : scriptRepository.findAll();
    }

    public Optional<Script> getScriptById(Long id) {
        return scriptRepository.findById(id);
    }

    public List<ScriptVersion> getScriptVersions(Long scriptId) {
        return scriptVersionRepository.findByScriptIdOrderByVersionNumberDesc(scriptId);
    }

    public Optional<ScriptVersion> getScriptVersion(Long scriptId, Long versionId) {
        return scriptVersionRepository.findById(versionId);
    }

    public Optional<ScriptVersion> getScriptVersionByNumber(Long scriptId, Integer versionNumber) {
        return scriptVersionRepository.findByScriptIdAndVersionNumber(scriptId, versionNumber);
    }

    public Optional<ScriptVersion> getDraftVersion(Long scriptId) {
        return scriptVersionRepository.findByScriptIdAndDraftTrue(scriptId);
    }

    public Optional<ScriptVersion> getActiveVersion(Long scriptId) {
        return scriptVersionRepository.findByScriptIdAndActiveTrue(scriptId);
    }

    /** Latest version with null content replaced by an empty string; empty on any lookup error. */
    public Optional<ScriptVersion> getLatestScriptVersion(Long scriptId) {
        if (scriptId == null) {
            return Optional.empty();
        }
        try {
            Optional<ScriptVersion> latest = scriptVersionRepository.findLatestVersion(scriptId);
            latest.filter(v -> v.getContent() == null).ifPresent(v -> v.setContent(""));
            return latest;
        } catch (Exception e) {
            logger.error("Error loading latest version for script {}: {}", scriptId, e.getMessage(), e);
            return Optional.empty();
        }
    }

    /** Creates the script with version 1 as draft. */
    @Transactional
    public Script createScript(ScriptRequest request) {
        String currentUser = ScriptVersionService.currentUsername();
        rejectDuplicateName(request.getName(), request.getFolderId(), null);

        Script script = new Script();
        script.setName(request.getName());
        script.setDescription(request.getDescription());
        script.setFolderId(request.getFolderId());
        script.setLanguage(request.getLanguage());
        script.setCategory(request.getCategory());
        script.setCurrentVersion(1);
        script.setDraftVersion(1);
        script.setCreatedBy(currentUser);
        script.setUpdatedBy(currentUser);
        Script savedScript = scriptRepository.save(script);

        ScriptVersion version = new ScriptVersion();
        version.setScriptId(savedScript.getId());
        version.setVersionNumber(1);
        version.setContent(request.getContent());
        version.setComment(request.getComment() != null ? request.getComment() : "Initial draft");
        version.setDraft(true);
        version.setCreatedBy(currentUser);
        scriptVersionRepository.save(version);
        return savedScript;
    }

    @Transactional
    public Script updateScript(Script script) {
        String currentUser = ScriptVersionService.currentUsername();
        rejectDuplicateName(script.getName(), script.getFolderId(), script.getId());
        script.setUpdatedBy(currentUser);
        script.setUpdatedAt(LocalDateTime.now());
        return scriptRepository.save(script);
    }

    @Transactional
    public void deleteScript(Long scriptId) {
        if (scriptRepository.findById(scriptId).isEmpty()) {
            throw new IllegalArgumentException("Script not found with ID: " + scriptId);
        }
        List<ScriptVersion> versions = scriptVersionRepository.findByScriptIdOrderByVersionNumberDesc(scriptId);
        if (!versions.isEmpty()) {
            scriptVersionRepository.deleteAll(versions);
        }
        scriptRepository.deleteById(scriptId);
    }

    public ScriptVersion createScriptVersion(Long scriptId, String content, String comment) {
        return scriptVersionService.createScriptVersion(scriptId, content, comment);
    }

    public ScriptVersion publishDraftVersion(Long scriptId) {
        return scriptVersionService.publishDraftVersion(scriptId);
    }

    public ScriptVersion setActiveVersion(Long scriptId, Integer versionNumber) {
        return scriptVersionService.setActiveVersion(scriptId, versionNumber);
    }

    public String compareVersions(Long scriptId, Long sourceVersionId, Long targetVersionId) {
        return scriptVersionService.compareVersions(scriptId, sourceVersionId, targetVersionId);
    }

    public Map<String, Object> executeScript(String scriptContent, Map<String, Object> inputData, String language) {
        return executeScript(scriptContent, inputData, language, false);
    }

    /** Runs the script; with cleanOutput all underscore metadata keys are stripped from the output. */
    public Map<String, Object> executeScript(String scriptContent, Map<String, Object> inputData,
                                             String language, boolean cleanOutput) {
        Map<String, Object> result = scriptExecutionService.executeScript(scriptContent, inputData, language);
        if (result.get("output") instanceof Map) {
            @SuppressWarnings("unchecked")
            Map<String, Object> output = (Map<String, Object>) result.get("output");
            if (cleanOutput) {
                result.put("output", removeMetadata(output));
            } else {
                output.put("_executionTimestamp", LocalDateTime.now().toString());
            }
        }
        return result;
    }

    private void rejectDuplicateName(String name, Long folderId, Long excludeScriptId) {
        List<Script> scriptsInFolder = folderId != null
                ? scriptRepository.findByFolderId(folderId)
                : scriptRepository.findByFolderIdIsNull();
        boolean duplicate = scriptsInFolder.stream()
                .filter(s -> !s.getId().equals(excludeScriptId))
                .anyMatch(s -> s.getName().equalsIgnoreCase(name.trim()));
        if (duplicate) {
            throw new IllegalArgumentException("A script with the name '" + name
                    + "' already exists in this folder. Please choose a different name.");
        }
    }

    private static Map<String, Object> removeMetadata(Map<String, Object> output) {
        Map<String, Object> clean = new HashMap<>();
        for (Map.Entry<String, Object> entry : output.entrySet()) {
            if (entry.getKey().startsWith("_")) {
                continue;
            }
            if (entry.getValue() instanceof Map) {
                @SuppressWarnings("unchecked")
                Map<String, Object> nested = (Map<String, Object>) entry.getValue();
                clean.put(entry.getKey(), removeMetadata(nested));
            } else {
                clean.put(entry.getKey(), entry.getValue());
            }
        }
        return clean;
    }
}
