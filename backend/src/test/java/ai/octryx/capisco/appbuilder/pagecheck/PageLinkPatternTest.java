package ai.octryx.capisco.appbuilder.pagecheck;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** A page counts as reachable when another page links to it - by link column, button navigation or a view path. */
class PageLinkPatternTest {

    static List<String> targets(String layout) {
        List<String> out = new ArrayList<>();
        Matcher m = PageCheckService.LINK_IN_LAYOUT.matcher(layout);
        while (m.find()) out.add(m.group(1) != null ? m.group(1) : m.group(2));
        return out;
    }

    @Test
    @DisplayName("pageId links, button navigateTo and /appbuilder/<id>/view paths are all links")
    void linkForms() {
        assertEquals(List.of("12"), targets("{\"linkColumns\":\"{\\\"case\\\":{\\\"pageId\\\":12}}\"}"), "JSON in JSON");
        assertEquals(List.of("149"), targets("{\"properties\":{\"navigateTo\":\"149\"}}"), "button navigation");
        assertEquals(List.of("150"), targets("{\"path\":\"/appbuilder/150/view?ticket_id=1\"}"), "view path");
        assertEquals(List.of(), targets("{\"navigateTo\":\"/tickets\"}"), "an application path names no page id");
    }
}
