package ai.octryx.capisco.script.service;

import ai.octryx.capisco.script.model.ScriptFolder;
import ai.octryx.capisco.script.repository.ScriptFolderRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class ScriptFolderService {
    @Autowired
    private ScriptFolderRepository scriptFolderRepository;

    public List<ScriptFolder> getAllFolders() {
        return scriptFolderRepository.findAll();
    }

    public List<ScriptFolder> getRootFolders() {
        return scriptFolderRepository.findByParentIdIsNull();
    }

    public List<ScriptFolder> getChildFolders(Long parentId) {
        return scriptFolderRepository.findByParentId(parentId);
    }

    public ScriptFolder createFolder(ScriptFolder folder) {
        folder.setCreatedBy(getCurrentUsername());
        folder.setUpdatedBy(getCurrentUsername());
        return scriptFolderRepository.save(folder);
    }

    public ScriptFolder updateFolder(ScriptFolder folder) {
        folder.setUpdatedBy(getCurrentUsername());
        return scriptFolderRepository.save(folder);
    }

    public void deleteFolder(Long folderId) {
        scriptFolderRepository.deleteById(folderId);
    }

    private String getCurrentUsername() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.isAuthenticated()
               ? authentication.getName() : "system";
    }
}
