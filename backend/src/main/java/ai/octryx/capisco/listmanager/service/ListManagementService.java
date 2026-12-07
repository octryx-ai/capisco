package ai.octryx.capisco.listmanager.service;

import ai.octryx.capisco.listmanager.dto.*;
import ai.octryx.capisco.listmanager.model.*;
import ai.octryx.capisco.listmanager.repository.*;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@Transactional
public class ListManagementService {

    @Autowired
    private ListDefinitionRepository listDefinitionRepository;

    @Autowired
    private ColumnDefinitionRepository columnDefinitionRepository;

    @Autowired
    private ListEntryRepository listEntryRepository;

    /** Values of the default id column, to number a new entry; absent in slim tests. */
    @Autowired(required = false)
    private ai.octryx.capisco.listmanager.repository.EntryValueRepository entryValueRepository;

    @Autowired
    private TenantRepository tenantRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ListColumnService columns;

    /** Who is asking - their tenant, and the groups a release may be narrowed to. */
    @Autowired
    private ai.octryx.capisco.tenant.TenantContextService tenantContext;

    /** Tenants as a tree, each with its level and a display name carrying its parent chain. */
    public List<Map<String, Object>> getAllTenantsHierarchical() {
        return TenantHierarchy.tree(tenantRepository.findAll());
    }

    public Page<ListDefinitionDTO> getListDefinitionsWithFilters(Long tenantId, String searchTerm,
            String status, String dateFrom, String dateTo, Pageable pageable, String sortBy, String sortDir) {

        Page<ListDefinition> definitions;

        if (tenantId != null) {
            /*
             * Narrowed by the caller's groups, not only by their tenant. A list
             * released to one group of a tenant belongs on the screen of that
             * group and of nobody else in the tenant.
             */
            List<Long> groups = tenantContext.currentGroupIds();
            boolean everyGroup = tenantContext.reachesEveryGroup();
            if (searchTerm != null && !searchTerm.trim().isEmpty()) {
                definitions = listDefinitionRepository.findUsableBySearch(
                    tenantId, groups, everyGroup, searchTerm.trim(), pageable);
            } else {
                definitions = listDefinitionRepository.findUsableByStatus(
                    tenantId, groups, everyGroup, ListDefinition.ListStatus.ACTIVE, pageable);
            }
        } else {
            // Admin view - show all tenants (no hierarchical filtering)
            if (searchTerm != null && !searchTerm.trim().isEmpty()) {
                definitions = listDefinitionRepository.findByNameContainingIgnoreCaseOrderByNameAsc(searchTerm.trim(), pageable);
            } else {
                definitions = listDefinitionRepository.findByStatusOrderByNameAsc(ListDefinition.ListStatus.ACTIVE, pageable);
            }
        }

        return definitions.map(definition -> convertToDTO(definition, tenantId));
    }

    public ListDefinitionDTO getListDefinition(Long id, Long tenantId) {
        ListDefinition definition = listDefinitionRepository.findByIdAndTenantIdWithColumns(id, tenantId)
            .orElseThrow(() -> new RuntimeException("List definition not found"));

        ListDefinitionDTO dto = convertToDTO(definition, tenantId);
        dto.setColumnDefinitions(definition.getColumnDefinitions().stream()
            .map(ListDtos::column)
            .collect(Collectors.toList()));

        return dto;
    }

    public ListDefinitionDTO createListDefinition(ListDefinitionDTO dto, Long userId) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new RuntimeException("User not found"));

        Tenant tenant = tenantRepository.findById(dto.getTenantId())
            .orElseThrow(() -> new RuntimeException("Tenant not found"));

        if (listDefinitionRepository.existsByNameAndTenantId(dto.getName(), dto.getTenantId())) {
            throw new RuntimeException("List definition with this name already exists for this tenant");
        }

        ListDefinition definition = new ListDefinition(dto.getName(), dto.getDescription(), tenant, user);
        definition.setStatus(dto.getStatus() != null ? dto.getStatus() : ListDefinition.ListStatus.ACTIVE);
        definition.setOutputTag(dto.getOutputTag());
        definition.setOutputDescription(dto.getOutputDescription());
        definition.setMatchType(dto.getMatchType() != null ? dto.getMatchType() : ListDefinition.MatchType.ANY);

        if (dto.getUniqueIdentifier() == null || dto.getUniqueIdentifier().trim().isEmpty()) {
            definition.setUniqueIdentifier(generateUniqueIdentifier(dto.getName()));
        } else {
            definition.setUniqueIdentifier(dto.getUniqueIdentifier());
        }

        definition = listDefinitionRepository.save(definition);

        createDefaultIdColumn(definition, user);

        if (dto.getColumnDefinitions() != null) {
            for (ColumnDefinitionDTO colDto : dto.getColumnDefinitions()) {
                columns.createColumnDefinition(definition.getId(), colDto, userId);
            }
        }

        return convertToDTO(definition);
    }

    public ListDefinitionDTO updateListDefinition(Long id, ListDefinitionDTO dto, Long userId) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new RuntimeException("User not found"));

        ListDefinition definition = listDefinitionRepository.findByIdAndTenantId(id, dto.getTenantId())
            .orElseThrow(() -> new RuntimeException("List definition not found"));

        definition.setName(dto.getName());
        definition.setDescription(dto.getDescription());
        definition.setStatus(dto.getStatus());
        definition.setOutputTag(dto.getOutputTag());
        definition.setOutputDescription(dto.getOutputDescription());
        definition.setMatchType(dto.getMatchType());
        definition.setUpdatedBy(user);

        definition = listDefinitionRepository.save(definition);
        return convertToDTO(definition);
    }

    public void deleteListDefinition(Long id, Long tenantId) {
        ListDefinition definition = listDefinitionRepository.findByIdAndTenantId(id, tenantId)
            .orElseThrow(() -> new RuntimeException("List definition not found"));

        listDefinitionRepository.delete(definition);
    }

    public Page<ListEntryDTO> getListEntries(Long listDefinitionId, Long tenantId, String searchTerm, Pageable pageable) {
        /*
         * Asked before the entries are read, not only before they are written.
         * They are the caller's own tenant's rows either way, so nothing of
         * anybody else's was ever reachable - but "may this group use this list"
         * is answered the same way whether somebody is looking or typing.
         */
        if (tenantId != null && !listDefinitionRepository.isUsableBy(listDefinitionId, tenantId,
                tenantContext.currentGroupIds(), tenantContext.reachesEveryGroup())) {
            throw new AccessDeniedException("This list is not released to you.");
        }
        Page<ListEntry> entries;

        if (searchTerm != null && !searchTerm.trim().isEmpty()) {
            entries = listEntryRepository.findByListDefinitionIdAndTenantIdAndSearch(
                listDefinitionId, tenantId, searchTerm.trim(), pageable);
        } else {
            entries = listEntryRepository.findByListDefinitionIdAndTenantIdWithValues(
                listDefinitionId, tenantId, pageable);
        }

        return entries.map(this::convertToDTO);
    }

    public ListEntryDTO getListEntry(Long id, Long tenantId) {
        ListEntry entry = listEntryRepository.findByIdAndTenantIdWithValues(id, tenantId)
            .orElseThrow(() -> new RuntimeException("List entry not found"));

        return convertToDTO(entry);
    }

    public ListEntryDTO createListEntry(ListEntryDTO dto, Long userId) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new RuntimeException("User not found"));

        ListDefinition listDefinition = listDefinitionRepository.findById(dto.getListDefinitionId())
            .orElseThrow(() -> new RuntimeException("List definition not found"));

        /*
         * Refused before anything is written. Reading was already scoped to the
         * tenant, so nobody could see a list they were not given - but nothing
         * stopped them writing into one, and a list somebody is not subscribed
         * to should not quietly start holding their entries.
         */
        if (!listDefinitionRepository.isUsableBy(listDefinition.getId(), dto.getTenantId(),
                tenantContext.currentGroupIds(), tenantContext.reachesEveryGroup())) {
            throw new AccessDeniedException("The list '" + listDefinition.getName()
                    + "' is not released to you, so no entries can be added to it.");
        }

        Tenant tenant = tenantRepository.findById(dto.getTenantId())
            .orElseThrow(() -> new RuntimeException("Tenant not found"));

        ListEntry entry = new ListEntry(listDefinition, tenant, user);
        entry.setFromDate(dto.getFromDate());
        entry.setToDate(dto.getToDate());
        entry.setStatus(dto.getStatus() != null ? dto.getStatus() : ListEntry.EntryStatus.ACTIVE);

        entry = listEntryRepository.save(entry);

        applyEntryValues(entry, numbered(listDefinition, dto.getValues()));

        return convertToDTO(entry);
    }

    /**
     * The values with the list's default id column (mapping field entry_id) numbered when it was left empty: one more
     * than the highest number the list holds, as the "auto-increment" id promises.
     */
    private Map<String, String> numbered(ListDefinition list, Map<String, String> values) {
        Map<String, String> out = new java.util.LinkedHashMap<>(values == null ? Map.of() : values);
        if (entryValueRepository == null) return out;
        for (ColumnDefinition column : columnDefinitionRepository.findByListDefinitionIdOrderByDisplayOrderAsc(list.getId())) {
            if (!"entry_id".equals(column.getMappingField())) continue;
            String given = out.get(column.getColumnName());
            if (given != null && !given.isBlank()) continue;
            long highest = entryValueRepository.findDistinctValuesByColumnDefinitionId(column.getId()).stream()
                    .filter(v -> v != null && v.strip().matches("\\d{1,18}")).mapToLong(v -> Long.parseLong(v.strip()))
                    .max().orElse(0);
            out.put(column.getColumnName(), String.valueOf(highest + 1));
        }
        return out;
    }

    /** An edit that leaves the default id column empty keeps the entry's number; it is never cleared. */
    private Map<String, String> keptNumber(ListEntry entry, Map<String, String> values) {
        Map<String, String> out = new java.util.LinkedHashMap<>(values == null ? Map.of() : values);
        if (entryValueRepository == null) return out;
        for (ColumnDefinition column : columnDefinitionRepository.findByListDefinitionIdOrderByDisplayOrderAsc(
                entry.getListDefinition().getId())) {
            if (!"entry_id".equals(column.getMappingField())) continue;
            String given = out.get(column.getColumnName());
            if (given != null && !given.isBlank()) continue;
            entryValueRepository.findByEntryIdAndColumnDefinitionId(entry.getId(), column.getId())
                    .map(EntryValue::getValue).ifPresent(v -> out.put(column.getColumnName(), v));
        }
        return out;
    }

    public ListEntryDTO updateListEntry(Long id, ListEntryDTO dto, Long userId) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new RuntimeException("User not found"));

        ListEntry entry = listEntryRepository.findByIdAndTenantIdWithValues(id, dto.getTenantId())
            .orElseThrow(() -> new RuntimeException("List entry not found"));

        entry.setFromDate(dto.getFromDate());
        entry.setToDate(dto.getToDate());
        entry.setStatus(dto.getStatus());
        entry.setUpdatedBy(user);

        if (dto.getValues() != null) {
            applyEntryValues(entry, keptNumber(entry, dto.getValues()));
        }

        entry = listEntryRepository.save(entry);

        return convertToDTO(entry);
    }

    public void deleteListEntry(Long id, Long tenantId) {
        ListEntry entry = listEntryRepository.findByIdAndTenantIdWithValues(id, tenantId)
            .orElseThrow(() -> new RuntimeException("List entry not found"));

        listEntryRepository.delete(entry);
    }

    private String generateUniqueIdentifier(String name) {
        String sanitizedName = name.replaceAll("[^a-zA-Z0-9]", "-").toUpperCase();
        String timestamp = String.valueOf(System.currentTimeMillis());
        return "LIST-" + sanitizedName.substring(0, Math.min(sanitizedName.length(), 20)) + "-" + timestamp.substring(timestamp.length() - 8);
    }

    /** Every new list starts with an integer id column. */
    private void createDefaultIdColumn(ListDefinition listDefinition, User user) {
        ColumnDefinition idColumn = new ColumnDefinition(listDefinition, "id", ColumnDefinition.ColumnType.INTEGER, user);
        idColumn.setColumnSize(20);
        idColumn.setIsRequired(true);
        idColumn.setIsSearchable(true);
        idColumn.setDisplayOrder(1);
        idColumn.setMappingField("entry_id");
        idColumn.setMappingDescription("Unique identifier for list entries");

        columnDefinitionRepository.save(idColumn);
    }

    private void applyEntryValues(ListEntry entry, Map<String, String> values) {
        ListEntryFieldValidation.apply(entry, columnDefinitionRepository
            .findByListDefinitionIdOrderByDisplayOrderAsc(entry.getListDefinition().getId()), values);
    }

    private ListDefinitionDTO convertToDTO(ListDefinition definition) {
        return convertToDTO(definition, null);
    }

    /** Counted for whoever is looking: a list released to many tenants holds separate entries per tenant. */
    private ListDefinitionDTO convertToDTO(ListDefinition definition, Long viewingTenantId) {
        Long counting = viewingTenantId != null ? viewingTenantId
                : (definition.getTenant() == null ? null : definition.getTenant().getId());
        Long entries = counting == null ? null
                : listEntryRepository.countByListDefinitionIdAndTenantId(definition.getId(), counting);
        return ListDtos.definition(definition, entries, columnDefinitionRepository.countByListDefinitionId(definition.getId()));
    }

    private ListEntryDTO convertToDTO(ListEntry entry) {
        return ListDtos.entry(entry);
    }
}
