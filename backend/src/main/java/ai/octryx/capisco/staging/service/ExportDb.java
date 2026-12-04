package ai.octryx.capisco.staging.service;

import jakarta.persistence.EntityManager;
import java.util.*;
import java.util.function.Supplier;

import static ai.octryx.capisco.staging.service.ExportKinds.*;

/** Database access of the export: the entity manager and id-to-reference maps. */
final class ExportDb {

    private final Supplier<EntityManager> entityManager;
    
    EntityManager em() {
        return entityManager.get();
    }
    

    ExportDb(Supplier<EntityManager> entityManager) {
        this.entityManager = entityManager;
    }

    @SuppressWarnings("unchecked")
    Map<Long, String> idMap(String sql) {
        Map<Long, String> out = new HashMap<>();
        for (Object[] r : (List<Object[]>) em().createNativeQuery(sql).getResultList()) {
            out.put(((Number) r[0]).longValue(), String.valueOf(r[1]));
        }
        return out;
    }
}
