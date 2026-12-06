package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.appbuilder.dto.MappingItemDto;
import ai.octryx.capisco.appbuilder.dto.MappingListDto;
import ai.octryx.capisco.appbuilder.model.MappingItem;
import ai.octryx.capisco.appbuilder.model.MappingList;

import java.util.List;
import java.util.stream.Collectors;

/** Converts mapping lists between entity and DTO. */
final class MappingListMapper {

    private MappingListMapper() {
    }

    static MappingListDto toDto(MappingList entity) {
        MappingListDto dto = new MappingListDto();
        dto.setId(entity.getId());
        dto.setName(entity.getName());
        dto.setDescription(entity.getDescription());
        dto.setType(entity.getType());
        dto.setCreatedAt(entity.getCreatedAt());
        dto.setUpdatedAt(entity.getUpdatedAt());
        dto.setCreatedBy(entity.getCreatedBy());
        dto.setUpdatedBy(entity.getUpdatedBy());
        dto.setIsActive(entity.getIsActive());
        dto.setIsSystem(entity.getIsSystem());
        dto.setWorkspaceId(entity.getWorkspaceId());
        dto.setGlobal(entity.getWorkspaceId() == null);
        
        if (entity.getItems() != null) {
            dto.setItems(entity.getItems().stream()
                    .filter(MappingItem::getIsActive)
                    .sorted((a, b) -> a.getSortOrder().compareTo(b.getSortOrder()))
                    .map(MappingListMapper::toItemDto)
                    .collect(Collectors.toList()));
        }
        
        return dto;
    }
    
    static MappingItemDto toItemDto(MappingItem entity) {
        MappingItemDto dto = new MappingItemDto();
        dto.setId(entity.getId());
        dto.setSourceValue(entity.getSourceValue());
        // A copy: the live Hibernate collection would be read after the transaction.
        dto.setSourceValues(entity.getSourceValues() == null
                ? null : new java.util.ArrayList<>(entity.getSourceValues()));
        dto.setDisplayValue(entity.getDisplayValue());
        dto.setTextValue(entity.getTextValue());
        dto.setCustomRenderer(entity.getCustomRenderer());
        dto.setCustomStyle(entity.getCustomStyle());
        dto.setIconName(entity.getIconName());
        dto.setIconColor(entity.getIconColor());
        dto.setBackgroundColor(entity.getBackgroundColor());
        dto.setTextColor(entity.getTextColor());
        dto.setIconDisplayMode(entity.getIconDisplayMode());
        dto.setSortOrder(entity.getSortOrder());
        dto.setIsActive(entity.getIsActive());
        return dto;
    }
    
    static MappingList toEntity(MappingListDto dto) {
        MappingList entity = new MappingList();
        entity.setName(dto.getName());
        entity.setDescription(dto.getDescription());
        entity.setType(dto.getType());
        entity.setCreatedBy(dto.getCreatedBy());
        entity.setIsActive(true);
        entity.setIsSystem(false);
        
        if (dto.getItems() != null) {
            List<MappingItem> items = dto.getItems().stream()
                    .map(itemDto -> {
                        MappingItem item = new MappingItem();
                        item.setMappingList(entity);
                        item.setSourceValue(itemDto.getSourceValue());
                        item.setSourceValues(itemDto.getSourceValues());
                        item.setDisplayValue(itemDto.getDisplayValue());
                        item.setTextValue(itemDto.getTextValue());
                        item.setCustomRenderer(itemDto.getCustomRenderer());
                        item.setCustomStyle(itemDto.getCustomStyle());
                        item.setIconName(itemDto.getIconName());
                        item.setIconColor(itemDto.getIconColor());
                        item.setBackgroundColor(itemDto.getBackgroundColor());
                        item.setTextColor(itemDto.getTextColor());
                        item.setIconDisplayMode(itemDto.getIconDisplayMode());
                        item.setSortOrder(itemDto.getSortOrder() != null ? itemDto.getSortOrder() : 0);
                        item.setIsActive(true);
                        return item;
                    })
                    .collect(Collectors.toList());
            entity.setItems(items);
        }
        
        return entity;
    }
}
