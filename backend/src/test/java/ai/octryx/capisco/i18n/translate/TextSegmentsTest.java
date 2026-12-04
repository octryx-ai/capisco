package ai.octryx.capisco.i18n.translate;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** A help translation goes back into the HTML piece by piece - it is used only if the pieces still line up. */
class TextSegmentsTest {

    @Test
    @DisplayName("Markers kept in order and words around them: fits; reordered, dropped or emptied: refused")
    void fitsOnlyWhenThePiecesLineUp() {
        String source = "Click {{1}}Save{{2}} to continue";
        assertTrue(TextSegments.fits(source, "Cliquez sur {{1}}Enregistrer{{2}} pour continuer"));
        assertFalse(TextSegments.fits(source, "{{2}}Enregistrer{{1}} cliquez"), "order changed");
        assertFalse(TextSegments.fits(source, "Cliquez sur Enregistrer"), "markers dropped");
        assertFalse(TextSegments.fits(source, "Cliquez sur {{1}}{{2}}"), "the bold word lost its text");
        assertFalse(TextSegments.fits("{{1}} is the value", "Valeur{{1}} est la valeur"), "text where the source has none");
        assertEquals(List.of("a", "b", ""), TextSegments.split(TextSegments.join(List.of("a", "b", ""))));
    }

    @Test
    @DisplayName("Help translations are checked for their markers; long help texts go in smaller batches")
    void helpKindAndBatches() {
        assertTrue(GatewayTranslator.fits(MachineTranslator.Kind.HELP, "Open {{1}}it{{2}}", "Ouvrir {{1}}le{{2}}"));
        assertFalse(GatewayTranslator.fits(MachineTranslator.Kind.HELP, "Open {{1}}it{{2}}", "{{2}}le{{1}} ouvrir"));
        assertTrue(GatewayTranslator.fits(MachineTranslator.Kind.UI, "Open {{1}}it{{2}}", "{{2}}le{{1}} ouvrir"), "UI keeps the old rule");

        List<String> paragraphs = Collections.nCopies(10, "x".repeat(1000));
        assertEquals(List.of(6, 4), GatewayTranslator.batches(paragraphs).stream().map(List::size).toList());
        assertEquals(List.of(40, 5), GatewayTranslator.batches(Collections.nCopies(45, "Save")).stream().map(List::size).toList());
        assertEquals(List.of(1, 1), GatewayTranslator.batches(List.of("y".repeat(9000), "z")).stream().map(List::size).toList());
    }
}
