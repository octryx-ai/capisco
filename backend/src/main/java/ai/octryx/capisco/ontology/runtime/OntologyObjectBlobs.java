package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.blob.BlobOwnerPolicy;
import ai.octryx.capisco.tenant.TenantContextService;
import org.springframework.stereotype.Component;

/**
 * Files of ontology objects, referenced as {@code workspace:type:id}: whoever may open the object in that workspace
 * reads and attaches its files. A failing read of the object refuses both.
 */
@Component
public class OntologyObjectBlobs implements BlobOwnerPolicy {

    public static final String KIND = "ontology-object";

    private final ObjectViews views;
    private final TenantContextService tenants;

    public OntologyObjectBlobs(ObjectViews views, TenantContextService tenants) {
        this.views = views;
        this.tenants = tenants;
    }

    @Override
    public String kind() {
        return KIND;
    }

    @Override
    public boolean canRead(String ownerRef, Long pageId) {
        String[] parts = ownerRef == null ? new String[0] : ownerRef.split(":", 3);
        if (parts.length != 3 || parts[0].isBlank() || parts[1].isBlank() || parts[2].isBlank()) return false;
        try {
            return views.view(parts[0], parts[1], parts[2]) != null;
        } catch (RuntimeException notVisible) {
            return false;
        }
    }

    @Override
    public boolean canWrite(String ownerRef, Long pageId) {
        return canRead(ownerRef, pageId);
    }

    @Override
    public Long tenantOf(String ownerRef) {
        return tenants.getCurrentTenantId();
    }
}
