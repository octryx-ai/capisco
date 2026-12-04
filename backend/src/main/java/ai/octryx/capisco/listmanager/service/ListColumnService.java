package ai.octryx.capisco.listmanager.service;

import ai.octryx.capisco.appbuilder.repository.MappingListRepository;
import ai.octryx.capisco.listmanager.dto.ColumnDefinitionDTO;
import ai.octryx.capisco.listmanager.model.ColumnDefinition;
import ai.octryx.capisco.listmanager.model.ListDefinition;
import ai.octryx.capisco.listmanager.repository.ColumnDefinitionRepository;
import ai.octryx.capisco.listmanager.repository.ListDefinitionRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

/** The column definitions of a list: create, edit, remove. */
@Service
@Transactional
public class ListColumnService {

    @Autowired
    private ListDefinitionRepository listDefinitionRepository;

    @Autowired
    private ColumnDefinitionRepository columnDefinitionRepository;

    @Autowired
    private UserRepository userRepository;

    /** The one home of the vocabularies a list column may draw its values from. */
    @Autowired
    private MappingListRepository mappingListRepository;

    public List<ColumnDefinitionDTO> getColumnDefinitions(Long listDefinitionId) {
        return columnDefinitionRepository.findByListDefinitionIdOrderByDisplayOrderAsc(listDefinitionId)
            .stream()
            .map(ListDtos::column)
            .collect(Collectors.toList());
    }

    public ColumnDefinitionDTO createColumnDefinition(Long listDefinitionId, ColumnDefinitionDTO dto, Long userId) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new RuntimeException("User not found"));

        ListDefinition listDefinition = listDefinitionRepository.findById(listDefinitionId)
            .orElseThrow(() -> new RuntimeException("List definition not found"));

        if (columnDefinitionRepository.existsByListDefinitionIdAndColumnName(listDefinitionId, dto.getColumnName())) {
            throw new RuntimeException("Column with this name already exists in this list");
        }

        ColumnDefinition columnDef = new ColumnDefinition(listDefinition, dto.getColumnName(), dto.getColumnType(), user);
        columnDef.setColumnSize(dto.getColumnSize());
        columnDef.setIsRequired(dto.getIsRequired());
        columnDef.setDefaultValue(dto.getDefaultValue());
        columnDef.setIsSearchable(dto.getIsSearchable());
        columnDef.setValidationRegex(dto.getValidationRegex());
        columnDef.setValidationMessage(dto.getValidationMessage());
        columnDef.setMappingField(dto.getMappingField());
        columnDef.setMappingDescription(dto.getMappingDescription());
        applyVocabulary(columnDef, dto);

        if (dto.getDisplayOrder() == null) {
            Integer maxOrder = columnDefinitionRepository.findMaxDisplayOrderByListDefinitionId(listDefinitionId)
                .orElse(0);
            columnDef.setDisplayOrder(maxOrder + 1);
        } else {
            columnDef.setDisplayOrder(dto.getDisplayOrder());
        }

        columnDef = columnDefinitionRepository.save(columnDef);
        return ListDtos.column(columnDef);
    }

    public ColumnDefinitionDTO updateColumnDefinition(Long id, ColumnDefinitionDTO dto, Long userId) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new RuntimeException("User not found"));

        ColumnDefinition columnDef = columnDefinitionRepository.findById(id)
            .orElseThrow(() -> new RuntimeException("Column definition not found"));

        columnDef.setColumnName(dto.getColumnName());
        columnDef.setColumnType(dto.getColumnType());
        columnDef.setColumnSize(dto.getColumnSize());
        columnDef.setIsRequired(dto.getIsRequired());
        columnDef.setDefaultValue(dto.getDefaultValue());
        /*
         * Only when one is given. A caller that leaves the order out means
         * "leave it where it is"; taking null literally cleared the order and
         * sent the edited column to the bottom of its own list.
         */
        if (dto.getDisplayOrder() != null) {
            columnDef.setDisplayOrder(dto.getDisplayOrder());
        }
        columnDef.setIsSearchable(dto.getIsSearchable());
        columnDef.setValidationRegex(dto.getValidationRegex());
        columnDef.setValidationMessage(dto.getValidationMessage());
        columnDef.setMappingField(dto.getMappingField());
        columnDef.setMappingDescription(dto.getMappingDescription());
        applyVocabulary(columnDef, dto);
        columnDef.setUpdatedBy(user);

        columnDef = columnDefinitionRepository.save(columnDef);
        return ListDtos.column(columnDef);
    }

    public void deleteColumnDefinition(Long id) {
        ColumnDefinition columnDef = columnDefinitionRepository.findById(id)
            .orElseThrow(() -> new RuntimeException("Column definition not found"));

        columnDefinitionRepository.delete(columnDef);
    }

    /**
     * The column's role and where its values come from. Shared by create and update so the two cannot drift: a column
     * that can be given a vocabulary when it is made and not when it is edited is a column somebody has to delete and
     * recreate to fix a typo.
     */
    private void applyVocabulary(ColumnDefinition columnDef, ColumnDefinitionDTO dto) {
        if (dto.getIoType() != null) {
            columnDef.setIoType(dto.getIoType());
        }
        columnDef.setReferenceMapping(dto.getReferenceMapping());
        columnDef.setVocabulary(dto.getVocabularyId() == null ? null
                : mappingListRepository.findById(dto.getVocabularyId()).orElse(null));
    }
}
