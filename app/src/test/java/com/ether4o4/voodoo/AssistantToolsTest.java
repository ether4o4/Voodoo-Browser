package com.ether4o4.voodoo;

import org.json.*;
import org.junit.Test;
import static org.junit.Assert.*;

public class AssistantToolsTest {
    @Test public void acceptsProviderTextAndFencedAction() throws Exception {
        assertEquals("answer", AssistantTools.parse("The page shows three plans.").getString("op"));
        assertEquals("e2", AssistantTools.parse("```json\n{\"op\":\"click\",\"ref\":\"e2\"}\n```").getString("ref"));
    }
    @Test public void refusesUnsupportedCommandsAndUnboundedScrolling() {
        assertThrows(Exception.class, () -> AssistantTools.parse("{\"op\":\"javascript\"}"));
        assertThrows(Exception.class, () -> AssistantTools.parse("{\"op\":\"scroll\",\"pixels\":99999}"));
    }
    @Test public void sharesControlDescriptionsAndRejectsStaleOrDisabledRefs() throws Exception {
        JSONObject item = new JSONObject().put("ref","e2").put("name","Search").put("value","private").put("enabled",true);
        JSONObject page = new JSONObject().put("text","Search the catalog").put("elements",new JSONArray().put(item));
        assertFalse(AssistantTools.context(page).toString().contains("private"));
        assertEquals(item, AssistantTools.target(page,"e2"));
        assertThrows(Exception.class, () -> AssistantTools.target(page,"e1"));
        item.put("enabled",false);
        assertThrows(Exception.class, () -> AssistantTools.target(page,"e2"));
    }
}
