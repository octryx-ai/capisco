package ai.octryx.capisco.appbuilder;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static ai.octryx.capisco.appbuilder.controller.AppBuilderAttachmentController.servedMediaType;
import static org.junit.jupiter.api.Assertions.assertEquals;

/** A download is always served with a valid media type, whatever the uploader stored. */
class AttachmentMediaTypeTest {

    @Test
    void keepsAValidStoredType() {
        assertEquals(MediaType.APPLICATION_PDF, servedMediaType("application/pdf"));
    }

    @Test
    void fallsBackToOctetStreamForMissingOrInvalidTypes() {
        assertEquals(MediaType.APPLICATION_OCTET_STREAM, servedMediaType(null));
        assertEquals(MediaType.APPLICATION_OCTET_STREAM, servedMediaType(" "));
        assertEquals(MediaType.APPLICATION_OCTET_STREAM, servedMediaType("not a media type"));
        assertEquals(MediaType.APPLICATION_OCTET_STREAM, servedMediaType("text/"));
    }
}
