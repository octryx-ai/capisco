package ai.octryx.capisco.assistant;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.dataset.service.UserContextService;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.tenant.TenantContextService;
import org.springframework.stereotype.Service;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

/** Source-bound checks use a new persistence context, including after a long record read. */
@Service
public class AssistantDataAuthorization {
    private final DatasetRepository datasets;
    private final UserContextService users;
    private final TenantContextService tenants;
    private ai.octryx.capisco.tenant.TenantTableRuleRepository tableRules;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setTableRules(ai.octryx.capisco.tenant.TenantTableRuleRepository value) {
        tableRules = value;
    }

    public AssistantDataAuthorization(
            DatasetRepository datasets, UserContextService users, TenantContextService tenants) {
        this.datasets = datasets;
        this.users = users;
        this.tenants = tenants;
    }

    @Transactional(
            readOnly = true,
            propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
    public String stamp(String name) {
        Dataset dataset = datasets.findFirstByNameOrderByIdAsc(name);
        boolean queryRole =
                users.getCurrentUserRoles().stream()
                        .map(role -> role.replaceFirst("^ROLE_", ""))
                        .anyMatch(role -> Set.of("USER", "ADMIN").contains(role));
        if (dataset == null
                || !queryRole
                || !users.hasDatasetAccess()
                || dataset.getAllDataSources().size() != 1)
            throw new AccessDeniedException("assistant.scopeChanged");
        var source = dataset.getAllDataSources().getFirst();
        var keys =
                tenants.visibleTenantKeys(
                        ai.octryx.capisco.tenant.TenantKeyKind.from(
                                source.getTenantKeyKind(), source.getTenantKeyProperty()));
        var context = new TreeMap<String, Object>();
        context.put("dataset", dataset.getId());
        context.put("datasource", source.getId());
        context.put("tenantColumn", Objects.toString(source.getTenantColumn(), ""));
        context.put("tenantKind", Objects.toString(source.getTenantKeyKind(), ""));
        context.put("tenantKeyProperty", Objects.toString(source.getTenantKeyProperty(), ""));
        context.put("unrestricted", keys.isEmpty());
        context.put("tenants", new TreeSet<>(keys.orElse(Set.of())));
        context.put("schema", Objects.toString(source.getSchema(), ""));
        if (tableRules != null)
            context.put(
                    "tableRules",
                    tableRules.findByDatasourceIdOrderByTableNameAsc(source.getId()).stream()
                            .map(
                                    rule ->
                                            Arrays.asList(
                                                    rule.getTableName(),
                                                    rule.getBindingKind(),
                                                    rule.getLocalColumn(),
                                                    rule.getParentTable(),
                                                    rule.getParentKeyColumn(),
                                                    rule.getParentTenantColumn(),
                                                    rule.getParentKeyKind(),
                                                    rule.getParentKeyProperty(),
                                                    rule.getParentFilterColumn(),
                                                    rule.getParentFilterValue(),
                                                    rule.isGlobalRows()))
                            .toList());
        context.put("admin", users.isCurrentUserAdmin());
        context.put("rls", new TreeSet<>(users.getCurrentUserRlsClauses()));
        return AssistantPageService.hash(AssistantJson.write(context));
    }

    @Transactional(
            readOnly = true,
            propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
    public void require(JsonNode source) {
        String expected = source.path("authorizationStamp").asText();
        if (expected.isBlank() || !expected.equals(stamp(source.path("dataset").asText())))
            throw new AccessDeniedException("assistant.scopeChanged");
    }
}
