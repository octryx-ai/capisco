package ai.octryx.capisco.menu.service;

import ai.octryx.capisco.menu.model.MenuItem;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Builds the nested menu structure from a flat list of entries. */
final class MenuTree {

    private MenuTree() {
    }

    static List<Map<String, Object>> build(List<MenuItem> items) {
        Map<Long, List<MenuItem>> childrenMap = new HashMap<>();
        Map<Long, MenuItem> itemMap = new HashMap<>();

        for (MenuItem item : items) {
            itemMap.put(item.getId(), item);

            Long parentId = item.getParentId();
            if (parentId == null && "item".equals(item.getType())) {
                // a top-level item without a section stays hidden
                continue;
            }

            if (parentId == null) {
                if (!childrenMap.containsKey(null)) {
                    childrenMap.put(null, new ArrayList<>());
                }
                childrenMap.get(null).add(item);
            } else {
                if (!childrenMap.containsKey(parentId)) {
                    childrenMap.put(parentId, new ArrayList<>());
                }
                childrenMap.get(parentId).add(item);
            }
        }

        childrenMap.values().forEach(list ->
            list.sort(Comparator.comparing(MenuItem::getPosition, Comparator.nullsLast(Integer::compareTo))));

        return buildMenuLevel(null, childrenMap, itemMap);
    }

    private static List<Map<String, Object>> buildMenuLevel(Long parentId, Map<Long, List<MenuItem>> childrenMap, Map<Long, MenuItem> itemMap) {
        List<Map<String, Object>> result = new ArrayList<>();

        List<MenuItem> items = childrenMap.get(parentId);
        if (items == null) {
            return result;
        }

        for (MenuItem item : items) {
            Map<String, Object> node = new HashMap<>();
            node.put("id", item.getId());
            node.put("title", item.getTitle());
            node.put("path", item.getPath());
            node.put("icon", item.getIcon());
            node.put("position", item.getPosition());
            node.put("parentId", item.getParentId());
            node.put("external", item.getExternal());
            node.put("visible", item.getVisible());
            node.put("type", item.getType());
            node.put("component", item.getComponent());
            node.put("roles", item.getRoles());
            node.put("translationKey", item.getTranslationKey());

            List<Map<String, Object>> children = buildMenuLevel(item.getId(), childrenMap, itemMap);
            if (!children.isEmpty()) {
                node.put("children", children);
            }

            result.add(node);
        }

        return result;
    }
}
