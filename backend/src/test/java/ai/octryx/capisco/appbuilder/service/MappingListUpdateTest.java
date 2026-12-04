package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.appbuilder.dto.MappingItemDto;
import ai.octryx.capisco.appbuilder.dto.MappingListDto;
import ai.octryx.capisco.appbuilder.model.MappingItem;
import ai.octryx.capisco.appbuilder.model.MappingList;
import ai.octryx.capisco.appbuilder.repository.MappingItemRepository;
import ai.octryx.capisco.appbuilder.repository.MappingListRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Saving without a change has to yield the same list, every field of every entry included. The list is invented and
 * the repository is a lean proxy.
 */
class MappingListUpdateTest {

    private static final class ExistingRows {
        MappingList present;
    }

    private MappingListService serviceWith(ExistingRows stored) {
        MappingListRepository lists = (MappingListRepository) Proxy.newProxyInstance(
                MappingListRepository.class.getClassLoader(),
                new Class<?>[]{MappingListRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findById", "findByIdWithItems" -> Optional.ofNullable(stored.present);
                    case "save" -> args[0];
                    case "existsByNameAndIsActiveTrue" -> false;
                    default -> emptyValue(method.getReturnType());
                });
        MappingItemRepository entries = (MappingItemRepository) Proxy.newProxyInstance(
                MappingItemRepository.class.getClassLoader(),
                new Class<?>[]{MappingItemRepository.class},
                (proxy, method, args) -> "save".equals(method.getName())
                        ? args[0] : emptyValue(method.getReturnType()));
        return new MappingListService(lists, entries);
    }

    private static Object emptyValue(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (type == List.class) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }

    /** A stored list as it would come from the database. */
    private MappingList existingList() {
        MappingList list = new MappingList();
        list.setId(40L);
        list.setName("Order attribute");
        list.setType("STATIC");
        list.setIsActive(true);
        list.setIsSystem(false);
        // The form does not even know the stable identifier - it must not disappear regardless.
        list.setUuid("11111111-2222-3333-4444-555555555555");

        MappingItem single = new MappingItem();
        single.setId(501L);
        single.setSourceValue("00");
        single.setSourceValues(new ArrayList<>());
        single.setDisplayValue("No priority");
        single.setTextValue("No Priority");
        single.setCustomRenderer("icon");
        single.setIconName("minus");
        single.setIconColor("#226f84");
        single.setSortOrder(0);
        single.setIsActive(true);
        single.setMappingList(list);

        MappingItem multiple = new MappingItem();
        multiple.setId(502L);
        multiple.setSourceValues(new ArrayList<>(List.of("10", "11")));
        multiple.setDisplayValue("Multiple");
        multiple.setTextValue("Multi");
        multiple.setSortOrder(1);
        multiple.setIsActive(true);
        multiple.setMappingList(list);

        list.setItems(new ArrayList<>(List.of(single, multiple)));
        return list;
    }

    /** Exactly what the form hands back out of the loaded list. */
    private MappingListDto fromForm(MappingList list) {
        MappingListDto dto = new MappingListDto();
        dto.setName(list.getName());
        dto.setType(list.getType());
        dto.setUpdatedBy("admin");
        List<MappingItemDto> entries = new ArrayList<>();
        for (MappingItem source : list.getItems()) {
            MappingItemDto itemDto = new MappingItemDto();
            itemDto.setId(source.getId());
            itemDto.setSourceValue(source.getSourceValue());
            itemDto.setSourceValues(source.getSourceValues() == null
                    ? null : new ArrayList<>(source.getSourceValues()));
            itemDto.setDisplayValue(source.getDisplayValue());
            itemDto.setTextValue(source.getTextValue());
            itemDto.setCustomRenderer(source.getCustomRenderer());
            itemDto.setIconName(source.getIconName());
            itemDto.setIconColor(source.getIconColor());
            itemDto.setSortOrder(source.getSortOrder());
            itemDto.setIsActive(source.getIsActive());
            entries.add(itemDto);
        }
        dto.setItems(entries);
        return dto;
    }

    @Test
    @DisplayName("Saving without a change leaves the text value and the multiple values standing")
    void savingWithoutAChangeChangesNothing() {
        ExistingRows stored = new ExistingRows();
        stored.present = existingList();

        MappingListDto result = serviceWith(stored)
                .updateMappingList(40L, fromForm(stored.present));

        assertEquals(2, result.getItems().size());
        assertEquals("No Priority", result.getItems().get(0).getTextValue(),
                "the text value must not be lost on save");
        assertEquals("Multi", result.getItems().get(1).getTextValue());
        assertEquals(List.of("10", "11"), result.getItems().get(1).getSourceValues(),
                "multiple source values must not be lost on save");
        assertEquals("icon", result.getItems().get(0).getCustomRenderer());
        assertEquals("minus", result.getItems().get(0).getIconName());
        assertEquals("#226f84", result.getItems().get(0).getIconColor());
    }

    @Test
    @DisplayName("The entries keep their ids and the list keeps its stable identifier")
    void keepsIdsAndKey() {
        ExistingRows stored = new ExistingRows();
        stored.present = existingList();

        MappingListDto result = serviceWith(stored)
                .updateMappingList(40L, fromForm(stored.present));

        assertEquals(501L, result.getItems().get(0).getId(),
                "an unchanged entry must not be deleted and created again");
        assertEquals(502L, result.getItems().get(1).getId());
        assertEquals("11111111-2222-3333-4444-555555555555", stored.present.getUuid(),
                "a field the form does not know stays unchanged");
    }

    @Test
    @DisplayName("A real change arrives - and only that one")
    void onlyTheChangeArrives() {
        ExistingRows stored = new ExistingRows();
        stored.present = existingList();

        MappingListDto edited = fromForm(stored.present);
        edited.getItems().get(0).setDisplayValue("No priority (checked)");

        MappingListDto result = serviceWith(stored).updateMappingList(40L, edited);

        assertEquals("No priority (checked)", result.getItems().get(0).getDisplayValue());
        assertEquals("No Priority", result.getItems().get(0).getTextValue());
        assertEquals("Multiple", result.getItems().get(1).getDisplayValue());
        assertEquals("Multi", result.getItems().get(1).getTextValue());
    }

    @Test
    @DisplayName("A removed entry disappears, a new one is added")
    void removingAndAdding() {
        ExistingRows stored = new ExistingRows();
        stored.present = existingList();

        MappingListDto edited = fromForm(stored.present);
        edited.getItems().remove(1);
        MappingItemDto fresh = new MappingItemDto();
        fresh.setSourceValue("99");
        fresh.setDisplayValue("Unknown");
        fresh.setTextValue("Unknown");
        edited.getItems().add(fresh);

        MappingListDto result = serviceWith(stored).updateMappingList(40L, edited);

        assertEquals(2, result.getItems().size());
        assertEquals(501L, result.getItems().get(0).getId());
        assertEquals("Unknown", result.getItems().get(1).getTextValue());
        assertEquals(1, result.getItems().get(1).getSortOrder(), "the position follows the order");
    }
}
