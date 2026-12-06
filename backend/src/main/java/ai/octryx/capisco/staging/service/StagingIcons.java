package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.appbuilder.icons.IconAsset;
import ai.octryx.capisco.appbuilder.icons.IconAssetRepository;
import ai.octryx.capisco.appbuilder.icons.IconFiles;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;

import static ai.octryx.capisco.staging.service.ExportKinds.MAPPER;
import static ai.octryx.capisco.staging.service.ExportKinds.fileName;

/**
 * Uploaded icons of the icon library travel as icons/&lt;key&gt;.json with the picture as base64, so pages that name
 * them draw the same in the target. An import checks each picture again like an upload (SVGs are cleaned).
 */
@Service
public class StagingIcons {

    static final String FOLDER = "icons";
    private static final Logger logger = LoggerFactory.getLogger(StagingIcons.class);

    private final IconAssetRepository icons;

    public StagingIcons(IconAssetRepository icons) {
        this.icons = icons;
    }

    void collect(Map<String, String> files, Set<String> failed) {
        try {
            for (IconAsset icon : icons.findAllByOrderByIconKeyAsc()) {
                Map<String, Object> object = new TreeMap<>();
                object.put("key", icon.getIconKey());
                object.put("label", icon.getLabel());
                object.put("contentType", icon.getContentType());
                object.put("data", Base64.getEncoder().encodeToString(icon.getBytes()));
                files.put(FOLDER + "/" + fileName(icon.getIconKey()) + ".json", MAPPER.writeValueAsString(object));
            }
        } catch (Exception e) {
            failed.add(FOLDER);
            logger.warn("Icons not exported: {}", e.getMessage());
        }
    }

    String apply(JsonNode content, List<String> hints) {
        IconFiles.Picture picture;
        String key;
        try {
            key = IconFiles.key(content.path("key").asText(""));
            picture = IconFiles.check(Base64.getDecoder().decode(content.path("data").asText("")));
        } catch (IllegalArgumentException e) {
            hints.add(FOLDER + "/" + content.path("key").asText("?") + ".json: " + e.getMessage());
            return "skipped";
        }
        String label = label(content);
        IconAsset icon = icons.findByIconKey(key).orElseGet(IconAsset::new);
        String sha = IconFiles.sha256(picture.bytes());
        if (icon.getId() != null && sha.equals(icon.getSha256()) && Objects.equals(label, icon.getLabel())) return "unchanged";
        boolean present = icon.getId() != null;
        icon.setIconKey(key);
        icon.setLabel(label);
        icon.setContentType(picture.type());
        icon.setBytes(picture.bytes());
        icon.setSizeBytes(picture.bytes().length);
        icon.setSha256(sha);
        icon.setUpdatedAt(Instant.now());
        icon.setUpdatedBy("staging");
        icons.save(icon);
        return present ? "changed" : "created";
    }

    StagingImportService.Difference compare(JsonNode content) {
        String key = content.path("key").asText("");
        var present = icons.findByIconKey(key);
        if (present.isEmpty()) return new StagingImportService.Difference(FOLDER, key, key, "new", List.of(), "willCreate");
        String sha;
        try {
            sha = IconFiles.sha256(IconFiles.check(Base64.getDecoder().decode(content.path("data").asText(""))).bytes());
        } catch (IllegalArgumentException e) {
            return new StagingImportService.Difference(FOLDER, key, key, "unreadable", List.of(), "unreadable", e.getMessage());
        }
        List<String> differing = new ArrayList<>();
        if (!sha.equals(present.get().getSha256())) differing.add("picture");
        if (!Objects.equals(label(content), present.get().getLabel())) differing.add("label");
        return new StagingImportService.Difference(FOLDER, key, key, differing.isEmpty() ? "unchanged" : "changed", differing, "");
    }

    private static String label(JsonNode content) {
        String label = content.path("label").asText("").trim();
        return label.isEmpty() ? null : label.substring(0, Math.min(255, label.length()));
    }
}
