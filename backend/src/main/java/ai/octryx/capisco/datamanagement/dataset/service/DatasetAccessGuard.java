package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.dataset.model.DatasetACL;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetACLRepository;
import ai.octryx.capisco.group.Group;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;

import java.util.Set;
import java.util.function.Supplier;
import java.util.stream.Collectors;

/**
 * The access list of a dataset (dataset_acl), enforced on every read and write. An empty list means administrators
 * only, except for reads a published page makes in its viewer's name (the page's VIEW permission is the grant).
 */
@Component
public class DatasetAccessGuard {
    public enum Need { READ, WRITE }

    /** Allows everything - only for code that constructs the services by hand (tests). */
    public static final DatasetAccessGuard OPEN = new DatasetAccessGuard(null, null);

    /** Set while a registered statement of a published page runs; never from anything the browser sends. */
    private static final ThreadLocal<Boolean> PUBLISHED_PAGE = new ThreadLocal<>();

    private final DatasetACLRepository acl;
    private final UserContextService users;

    public DatasetAccessGuard(DatasetACLRepository acl, UserContextService users) {
        this.acl = acl;
        this.users = users;
    }

    /** Runs {@code call} as a read of a published page whose VIEW permission was checked by the caller. */
    public static <T> T forPublishedPage(Supplier<T> call) {
        Boolean before = PUBLISHED_PAGE.get();
        PUBLISHED_PAGE.set(Boolean.TRUE);
        try {
            return call.get();
        } finally {
            if (before == null) PUBLISHED_PAGE.remove(); else PUBLISHED_PAGE.set(before);
        }
    }

    public boolean allowed(Long datasetId, Need need) {
        if (acl == null || datasetId == null) return true;
        if (users.isCurrentUserAdmin()) return true;
        var entries = acl.findReadAccessByDatasetId(datasetId);
        if (entries.isEmpty()) {
            // fail closed: nobody granted anything, so only a published page's own read may pass
            return need == Need.READ && Boolean.TRUE.equals(PUBLISHED_PAGE.get());
        }
        Set<Long> groups = users.getCurrentUserGroups().stream().map(Group::getId).collect(Collectors.toSet());
        return entries.stream().anyMatch(e -> e.getGroupId() != null && groups.contains(e.getGroupId())
                && (need == Need.READ || e.getAccessType() == DatasetACL.AccessType.READ_WRITE));
    }

    public void require(Long datasetId, Need need) {
        if (!allowed(datasetId, need)) {
            throw new AccessDeniedException(need == Need.WRITE
                    ? "This dataset's access list does not allow you to write to it."
                    : "This dataset's access list does not include any of your groups.");
        }
    }
}
