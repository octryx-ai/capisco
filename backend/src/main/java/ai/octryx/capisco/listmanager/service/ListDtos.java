package ai.octryx.capisco.listmanager.service;

import ai.octryx.capisco.listmanager.dto.ColumnDefinitionDTO;
import ai.octryx.capisco.listmanager.dto.ListDefinitionDTO;
import ai.octryx.capisco.listmanager.dto.ListEntryDTO;
import ai.octryx.capisco.listmanager.model.ColumnDefinition;
import ai.octryx.capisco.listmanager.model.EntryValue;
import ai.octryx.capisco.listmanager.model.ListDefinition;
import ai.octryx.capisco.listmanager.model.ListEntry;

import java.util.HashMap;
import java.util.Map;

/** Entity to DTO conversions of the list administration. */
final class ListDtos {

    private ListDtos() {
    }

    /** {@code entryCount} null leaves the count unset (no tenant to count for). */
    static ListDefinitionDTO definition(ListDefinition definition, Long entryCount, long columnCount) {
        ListDefinitionDTO dto = new ListDefinitionDTO();
        dto.setId(definition.getId());
        dto.setName(definition.getName());
        dto.setUniqueIdentifier(definition.getUniqueIdentifier());
        dto.setDescription(definition.getDescription());
        dto.setStatus(definition.getStatus());
        dto.setOutputTag(definition.getOutputTag());
        dto.setOutputDescription(definition.getOutputDescription());
        dto.setMatchType(definition.getMatchType());
        dto.setCreatedAt(definition.getCreatedAt());
        dto.setUpdatedAt(definition.getUpdatedAt());
        if (definition.getTenant() != null) {
            dto.setTenantId(definition.getTenant().getId());
            dto.setTenantName(definition.getTenant().getName());
        }
        if (definition.getCreatedBy() != null) {
            dto.setCreatedById(definition.getCreatedBy().getId());
            dto.setCreatedByName(definition.getCreatedBy().getUsername());
        }
        if (definition.getUpdatedBy() != null) {
            dto.setUpdatedById(definition.getUpdatedBy().getId());
            dto.setUpdatedByName(definition.getUpdatedBy().getUsername());
        }
        if (entryCount != null) {
            dto.setEntryCount(entryCount);
        }
        dto.setColumnCount(columnCount);
        return dto;
    }

    static ColumnDefinitionDTO column(ColumnDefinition columnDef) {
        ColumnDefinitionDTO dto = new ColumnDefinitionDTO();
        dto.setId(columnDef.getId());
        dto.setListDefinitionId(columnDef.getListDefinition().getId());
        dto.setColumnName(columnDef.getColumnName());
        dto.setColumnType(columnDef.getColumnType());
        dto.setColumnSize(columnDef.getColumnSize());
        dto.setIsRequired(columnDef.getIsRequired());
        dto.setDefaultValue(columnDef.getDefaultValue());
        dto.setDisplayOrder(columnDef.getDisplayOrder());
        dto.setIsSearchable(columnDef.getIsSearchable());
        dto.setValidationRegex(columnDef.getValidationRegex());
        dto.setValidationMessage(columnDef.getValidationMessage());
        dto.setMappingField(columnDef.getMappingField());
        dto.setMappingDescription(columnDef.getMappingDescription());
        dto.setIoType(columnDef.getIoType());
        dto.setReferenceMapping(columnDef.getReferenceMapping());
        if (columnDef.getVocabulary() != null) {
            dto.setVocabularyId(columnDef.getVocabulary().getId());
            dto.setVocabularyName(columnDef.getVocabulary().getName());
        }
        dto.setCreatedAt(columnDef.getCreatedAt());
        dto.setUpdatedAt(columnDef.getUpdatedAt());
        if (columnDef.getCreatedBy() != null) {
            dto.setCreatedById(columnDef.getCreatedBy().getId());
            dto.setCreatedByName(columnDef.getCreatedBy().getUsername());
        }
        if (columnDef.getUpdatedBy() != null) {
            dto.setUpdatedById(columnDef.getUpdatedBy().getId());
            dto.setUpdatedByName(columnDef.getUpdatedBy().getUsername());
        }
        return dto;
    }

    static ListEntryDTO entry(ListEntry entry) {
        ListEntryDTO dto = new ListEntryDTO();
        dto.setId(entry.getId());
        dto.setListDefinitionId(entry.getListDefinition().getId());
        dto.setListDefinitionName(entry.getListDefinition().getName());
        dto.setTenantId(entry.getTenant().getId());
        dto.setTenantName(entry.getTenant().getName());
        dto.setFromDate(entry.getFromDate());
        dto.setToDate(entry.getToDate());
        dto.setStatus(entry.getStatus());
        dto.setCreatedAt(entry.getCreatedAt());
        dto.setUpdatedAt(entry.getUpdatedAt());
        if (entry.getCreatedBy() != null) {
            dto.setCreatedById(entry.getCreatedBy().getId());
            dto.setCreatedByName(entry.getCreatedBy().getUsername());
        }
        if (entry.getUpdatedBy() != null) {
            dto.setUpdatedById(entry.getUpdatedBy().getId());
            dto.setUpdatedByName(entry.getUpdatedBy().getUsername());
        }
        Map<String, String> values = new HashMap<>();
        for (EntryValue value : entry.getValues()) {
            values.put(value.getColumnDefinition().getColumnName(), value.getValue());
        }
        dto.setValues(values);
        return dto;
    }
}
