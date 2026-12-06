package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.OwnedListing;
import ai.octryx.capisco.workspace.ownership.OwnedObjectGuard;
import ai.octryx.capisco.appbuilder.dto.MappingListDto;
import ai.octryx.capisco.appbuilder.dto.MappingItemDto;
import ai.octryx.capisco.appbuilder.model.MappingList;
import ai.octryx.capisco.appbuilder.model.MappingItem;
import ai.octryx.capisco.appbuilder.repository.MappingListRepository;
import ai.octryx.capisco.appbuilder.repository.MappingItemRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class MappingListService {
    
    private final MappingListRepository mappingListRepository;
    private final MappingItemRepository mappingItemRepository;

    /** The editor comes from the security context, never from the form. */
    private String currentUser() {
        var auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        return auth != null ? auth.getName() : "system";
    }

    /** Workspace rules; absent only in tests that build the service by hand. */
    private OwnedObjectGuard guard;
    private OwnedListing listing;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setOwnership(OwnedObjectGuard guard, OwnedListing listing) {
        this.guard = guard;
        this.listing = listing;
    }

    // Short read transaction so the DTO conversion can still fetch the entry values.
    @Transactional(readOnly = true)
    public List<MappingListDto> getAllMappingLists() {
        return getAllMappingLists(null);
    }

    /** Lists one workspace may use (all without a workspace), with their assignments. */
    @Transactional(readOnly = true)
    public List<MappingListDto> getAllMappingLists(Long workspaceId) {
        List<MappingList> all = mappingListRepository.findByIsActiveTrueOrderByNameAsc();
        if (listing == null) return all.stream().map(MappingListMapper::toDto).collect(Collectors.toList());
        java.util.Map<String, List<Long>> assigned = listing.assignments(OwnedKind.MAPPING_LIST);
        return listing.filter(OwnedKind.MAPPING_LIST, all, MappingList::getId, MappingList::getWorkspaceId, workspaceId)
                .stream()
                .map(l -> {
                    MappingListDto dto = MappingListMapper.toDto(l);
                    dto.setAssignedWorkspaceIds(assigned.getOrDefault(String.valueOf(l.getId()), List.of()));
                    return dto;
                })
                .collect(Collectors.toList());
    }
    
    @Transactional(readOnly = true)
    public List<MappingListDto> getMappingListsByType(String type) {
        return mappingListRepository.findByTypeAndIsActiveTrueOrderByNameAsc(type)
                .stream()
                .map(MappingListMapper::toDto)
                .collect(Collectors.toList());
    }
    
    @Transactional(readOnly = true)
    public Optional<MappingListDto> getMappingListById(Long id) {
        return mappingListRepository.findByIdWithItems(id)
                .map(MappingListMapper::toDto);
    }
    
    public boolean existsByName(String name) {
        return mappingListRepository.existsByNameAndIsActiveTrue(name);
    }
    
    @Transactional
    public MappingListDto createMappingList(MappingListDto dto) {
        return createMappingList(dto, false);
    }
    
    @Transactional
    public MappingListDto createMappingList(MappingListDto dto, boolean overwrite) {
        Long owner = dto.getWorkspaceId();
        if (guard != null) {
            owner = guard.ownerForNew(OwnedKind.MAPPING_LIST, dto.getName(), dto.getWorkspaceId(),
                    Boolean.TRUE.equals(dto.getGlobal()), List.of(), overwrite);
        }
        Optional<MappingList> existingList = owner == null
                ? mappingListRepository.findFirstByNameAndIsActiveTrueAndWorkspaceIdIsNullOrderByIdAsc(dto.getName())
                : mappingListRepository.findFirstByNameAndIsActiveTrueAndWorkspaceIdOrderByIdAsc(dto.getName(), owner);
        
        if (existingList.isPresent() && !overwrite) {
            throw new IllegalArgumentException("A list with this name already exists");
        }
        
        if (existingList.isPresent() && overwrite) {
            // Update existing list
            MappingList existing = existingList.get();
            return updateExistingMappingList(existing, dto);
        } else {
            // Create new list
            MappingList mappingList = MappingListMapper.toEntity(dto);
            mappingList.setWorkspaceId(owner);
            mappingList = mappingListRepository.save(mappingList);
            
            log.info("Created mapping list: {} with ID: {}", dto.getName(), mappingList.getId());
            return MappingListMapper.toDto(mappingList);
        }
    }
    
    private MappingListDto updateExistingMappingList(MappingList existingList, MappingListDto dto) {
        // Update basic properties
        existingList.setDescription(dto.getDescription());
        existingList.setType(dto.getType());
        existingList.setUpdatedBy(currentUser());

        adoptEntries(existingList, dto.getItems());

        existingList = mappingListRepository.save(existingList);
        log.info("Overwrote mapping list: {} with ID: {}", dto.getName(), existingList.getId());
        return MappingListMapper.toDto(existingList);
    }
    
    @Transactional
    public MappingListDto updateMappingList(Long id, MappingListDto dto) {
        MappingList existingList = mappingListRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("List not found"));
        
        if (existingList.getIsSystem()) {
            throw new IllegalArgumentException("System lists cannot be edited");
        }
        
        if (guard != null) {
            guard.checkUpdate(OwnedKind.MAPPING_LIST, id, existingList.getWorkspaceId(), dto.getName(), List.of());
        } else if (!existingList.getName().equals(dto.getName())
                && mappingListRepository.existsByNameAndIsActiveTrue(dto.getName())) {
            throw new IllegalArgumentException("A list with this name already exists");
        }
        
        // Update basic properties
        existingList.setName(dto.getName());
        existingList.setDescription(dto.getDescription());
        existingList.setType(dto.getType());
        existingList.setUpdatedBy(currentUser());

        adoptEntries(existingList, dto.getItems());

        existingList = mappingListRepository.save(existingList);
        log.info("Updated mapping list: {} with ID: {}", dto.getName(), existingList.getId());
        return MappingListMapper.toDto(existingList);
    }

    /**
     * Updates entries in place by id so unknown fields and ids survive a save. {@code null} leaves entries untouched,
     * an empty list removes them all.
     */
    private void adoptEntries(MappingList list, List<MappingItemDto> requested) {
        if (requested == null) {
            return;
        }
        if (list.getItems() == null) {
            list.setItems(new java.util.ArrayList<>());
        }
        List<MappingItem> stored = list.getItems();

        // Whatever does not come back has been removed.
        java.util.Set<Long> keep = new java.util.HashSet<>();
        for (MappingItemDto itemDto : requested) {
            if (itemDto.getId() != null) keep.add(itemDto.getId());
        }
        stored.removeIf(present -> !keep.contains(present.getId()));

        java.util.Map<Long, MappingItem> byId = new java.util.HashMap<>();
        for (MappingItem present : stored) {
            byId.put(present.getId(), present);
        }

        for (int i = 0; i < requested.size(); i++) {
            MappingItemDto itemDto = requested.get(i);
            MappingItem entry = itemDto.getId() == null ? null : byId.get(itemDto.getId());
            if (entry == null) {
                entry = new MappingItem();
                entry.setMappingList(list);
                stored.add(entry);
            }
            adoptEntry(entry, itemDto, i);
        }
    }

    /** One entry field by field; the order gives the position in the list. */
    private void adoptEntry(MappingItem entry, MappingItemDto itemDto, int position) {
        entry.setSourceValue(itemDto.getSourceValue());
        setMultiValues(entry, itemDto.getSourceValues());
        entry.setDisplayValue(itemDto.getDisplayValue());
        entry.setTextValue(itemDto.getTextValue());
        entry.setCustomRenderer(itemDto.getCustomRenderer());
        entry.setCustomStyle(itemDto.getCustomStyle());
        entry.setIconName(itemDto.getIconName());
        entry.setIconColor(itemDto.getIconColor());
        entry.setBackgroundColor(itemDto.getBackgroundColor());
        entry.setTextColor(itemDto.getTextColor());
        entry.setIconDisplayMode(itemDto.getIconDisplayMode());
        entry.setSortOrder(position);
        entry.setIsActive(itemDto.getIsActive() == null ? Boolean.TRUE : itemDto.getIsActive());
    }

    /** Clears and refills the managed @ElementCollection; replacing it would leave old rows behind. */
    private void setMultiValues(MappingItem entry, List<String> values) {
        if (entry.getSourceValues() == null) {
            entry.setSourceValues(values == null ? null : new java.util.ArrayList<>(values));
            return;
        }
        entry.getSourceValues().clear();
        if (values != null) {
            entry.getSourceValues().addAll(values);
        }
    }

    @Transactional
    public void deleteMappingList(Long id) {
        MappingList mappingList = mappingListRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("List not found"));
        
        if (mappingList.getIsSystem()) {
            throw new IllegalArgumentException("System lists cannot be deleted");
        }
        if (guard != null) guard.checkDelete(OwnedKind.MAPPING_LIST, id, mappingList.getWorkspaceId(), mappingList.getName());
        
        mappingList.setIsActive(false);
        mappingListRepository.save(mappingList);
        log.info("Deleted mapping list with ID: {}", id);
    }
}
