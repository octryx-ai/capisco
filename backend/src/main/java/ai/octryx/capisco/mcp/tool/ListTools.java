package ai.octryx.capisco.mcp.tool;

import com.fasterxml.jackson.databind.node.ObjectNode;
import ai.octryx.capisco.appbuilder.controller.MappingListController;
import ai.octryx.capisco.appbuilder.dto.MappingListDto;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;

import static ai.octryx.capisco.mcp.tool.McpToolFactory.*;

/** Mapping lists: code -> display text, icon and colour, used by grids and summaries (mappingListId). */
@Configuration
public class ListTools {

    private final MappingListController lists;

    public ListTools(@Lazy MappingListController lists) {
        this.lists = lists;
    }

    @Bean McpTool listMappingLists() {
        return read("list_mapping_lists", "List mapping lists", "All mapping lists (id, name, type). A grid column or summary field "
                        + "with mappingListId shows a list's display text, icon and colour instead of the raw code.",
                schema(props()), a -> body(lists.getAllMappingLists(null)));
    }

    @Bean McpTool getMappingList() {
        return read("get_mapping_list", "Read a mapping list", "One mapping list with all items.",
                schema(props("listId", num("List id")), "listId"), a -> body(lists.getMappingListById(id(a, "listId"))));
    }

    @Bean McpTool saveMappingList() {
        return change("save_mapping_list", "Save a mapping list", "Creates a list (without listId) or replaces one. Texts are "
                        + "English (the source language); other languages are translated by the language management. Items: "
                        + "sourceValue (the code), displayValue, textValue, iconName, iconColor, sortOrder, isActive.",
                schema(props("listId", num("Existing list id (omit to create)"), "list", obj("The list: {name, type, items:[…]}")), "list"),
                a -> {
                    ObjectNode dto = ((ObjectNode) a.get("list")).deepCopy();
                    MappingListDto list = JSON.convertValue(dto, MappingListDto.class);
                    return a.has("listId") ? body(lists.updateMappingList(id(a, "listId"), list, "en"))
                            : body(lists.createMappingList(list, false, "en"));
                });
    }
}
