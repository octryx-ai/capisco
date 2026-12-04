package ai.octryx.capisco.script.processor;

import java.util.Map;

/** Executes scripts of one language; results are built with {@link ScriptResults}. */
public interface ScriptProcessor {

    /** With cleanOutput, no underscore metadata is added to the output. */
    Map<String, Object> executeScript(String scriptContent, Map<String, Object> inputData, boolean cleanOutput);

    String getLanguageName();
}
