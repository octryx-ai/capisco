package ai.octryx.capisco.staging.config;

import ai.octryx.capisco.staging.model.GitTarget;
import ai.octryx.capisco.staging.repository.GitTargetRepository;
import ai.octryx.capisco.staging.service.GitService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * The staging source a deployment reads its configuration from, defined by the environment instead of by an
 * administrator: {@code APP_STAGING_GIT_URL}, {@code _BRANCH}, {@code _SUBDIR}, {@code _USERNAME}, {@code _PASSWORD}.
 * Kept as the target named "environment" so the existing diff and pull work on it unchanged.
 */
@Component
public class StagingEnvironmentTarget {

    private static final Logger logger = LoggerFactory.getLogger(StagingEnvironmentTarget.class);
    static final String NAME = "environment";

    private final GitTargetRepository targets;
    private final String url;
    private final String branch;
    private final String subdir;

    public StagingEnvironmentTarget(GitTargetRepository targets,
                                    @Value("${app.staging.git.url:}") String url,
                                    @Value("${app.staging.git.branch:master}") String branch,
                                    @Value("${app.staging.git.subdir:}") String subdir) {
        this.targets = targets;
        this.url = url;
        this.branch = branch;
        this.subdir = GitService.normalizeSubdir(subdir);
    }

    @EventListener(ApplicationReadyEvent.class)
    public void register() {
        if (url == null || url.isBlank()) {
            return;
        }
        GitTarget target = targets.findAll().stream()
                .filter(t -> NAME.equals(t.getName()))
                .findFirst()
                .orElseGet(GitTarget::new);
        target.setName(NAME);
        target.setDescription("Defined by the environment (APP_STAGING_GIT_*) - read-only");
        target.setKind(GitTarget.Kind.REMOTE);
        target.setLocation(url);
        target.setBranch(branch);
        target.setSubdir(subdir.isEmpty() ? null : subdir);
        target.setManaged(true);
        target.setActive(true);
        // The environment holds this target's credentials, so none are kept in the row.
        target.setUsername(null);
        target.setSecret(null);
        targets.save(target);
        logger.info("Staging source from the environment: {} [{}]{}", url, branch,
                subdir.isEmpty() ? "" : " /" + subdir);
    }
}
