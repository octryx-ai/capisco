package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.connector.ConnectorPolicy;
import ai.octryx.capisco.security.AllowedDirectory;
import ai.octryx.capisco.staging.model.GitTarget;

import java.net.URI;
import java.nio.file.Path;
import java.util.Locale;

/**
 * Where a git target may point: a folder only below the operator's base directory, a remote only over http(s) to a
 * host the egress policy allows. The environment-managed remote is set by the operator and may use private networks.
 */
public final class GitTargetLocations {

    static final String FOLDER_BASE_SETTING = "app.staging.folder-base";

    private final AllowedDirectory folders;
    private final ConnectorPolicy policy;

    public GitTargetLocations(AllowedDirectory folders, ConnectorPolicy policy) {
        this.folders = folders;
        this.policy = policy;
    }

    /** The working folder of a FOLDER target, below the configured base directory. */
    public Path folder(GitTarget target) {
        return folders.resolve(target.getLocation());
    }

    /** The checked address of a REMOTE target; the name must resolve to addresses the policy allows. */
    public URI remote(GitTarget target) {
        URI uri = address(target);
        (target.isManaged() ? policy.withPrivateNetworks() : policy).checkResolved(uri);
        return uri;
    }

    private URI address(GitTarget target) {
        URI uri;
        try {
            uri = URI.create(target.getLocation() == null ? "" : target.getLocation().trim());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("The repository address is not a valid URL");
        }
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("https") && !scheme.equals("http")) {
            throw new IllegalArgumentException("Remote repositories are reached over http(s) only");
        }
        return (target.isManaged() ? policy.withPrivateNetworks() : policy).approveRequest(uri);
    }

    /** Checks a target before it is stored, so an address outside the rules is refused at once. */
    public void check(GitTarget target) {
        if (target.getKind() == GitTarget.Kind.FOLDER) folder(target);
        else address(target);
    }
}
