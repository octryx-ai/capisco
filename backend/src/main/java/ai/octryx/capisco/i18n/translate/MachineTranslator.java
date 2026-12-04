package ai.octryx.capisco.i18n.translate;

import java.util.List;

/** Translates texts with a language model. A result entry is null where the translation could not be used. */
public interface MachineTranslator {

    /** What is translated - decides the instruction to the model. */
    enum Kind {
        /** user interface texts (labels, hints, messages) */
        UI,
        /** technical field or column names; the result is a short readable label */
        FIELD_NAME,
        /** dynamic content: report texts, notes */
        CONTENT,
        /** paragraphs of a help page, cut into pieces by {{1}} markers where formatting begins or ends */
        HELP
    }

    boolean available();

    /** The model alias that translations are attributed to. */
    String model();

    List<String> translate(List<String> texts, String fromLanguage, String toLanguage, Kind kind) throws InterruptedException;
}
