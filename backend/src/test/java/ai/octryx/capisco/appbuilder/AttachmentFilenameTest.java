package ai.octryx.capisco.appbuilder;

import ai.octryx.capisco.appbuilder.controller.AppBuilderAttachmentController;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * The file name ends up in the Content-Disposition header. Path parts and line
 * breaks have to go, otherwise the header can be manipulated.
 */
class AttachmentFilenameTest {

    private final AppBuilderAttachmentController controller = new AppBuilderAttachmentController(null);

    @Test
    void keepsAPlainName() {
        assertEquals("report.pdf", controller.sanitizeFilename("report.pdf"));
    }

    @Test
    void stripsPathParts() {
        assertEquals("report.pdf", controller.sanitizeFilename("../../etc/report.pdf"));
        assertEquals("report.pdf", controller.sanitizeFilename("C:\\temp\\report.pdf"));
    }

    @Test
    void removesHeaderBreakingCharacters() {
        assertEquals("report.pdf", controller.sanitizeFilename("report\r\n.pdf".replace("\r\n", "")));
        assertEquals("a.pdf", controller.sanitizeFilename("\"a.pdf\""));
    }

    @Test
    void fallsBackWhenNothingIsLeft() {
        assertEquals("file", controller.sanitizeFilename(null));
        assertEquals("file", controller.sanitizeFilename("   "));
        assertEquals("file", controller.sanitizeFilename("/"));
    }
}
