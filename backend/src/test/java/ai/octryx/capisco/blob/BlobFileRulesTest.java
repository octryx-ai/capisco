package ai.octryx.capisco.blob;

import ai.octryx.capisco.blob.storage.FileSystemBlobStorage;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class BlobFileRulesTest {

    @Test
    @DisplayName("File names lose paths, control and reserved characters, leading dots, and keep their extension")
    void normalisedNames() {
        assertEquals("report.pdf", BlobFileNames.normalise("C:\\Users\\x\\report.pdf"));
        assertEquals("evil.sh", BlobFileNames.normalise("../../.evil.sh"));
        assertEquals("a b.txt", BlobFileNames.normalise("a\r\n  b.txt"));
        assertEquals("abc.txt", BlobFileNames.normalise("a<b>c?.txt"));
        assertEquals("file", BlobFileNames.normalise("..."));
        assertEquals("file", BlobFileNames.normalise(null));
        assertEquals("_CON.txt", BlobFileNames.normalise("CON.txt"));
        assertEquals("\u00e9t\u00e9.txt", BlobFileNames.normalise("e\u0301te\u0301.txt"), "NFC");
        assertEquals("invoicefdp.pdf", BlobFileNames.normalise("invoice\u202Efdp.pdf"), "bidi controls are removed");
        String longName = "x".repeat(400) + ".docx";
        String cut = BlobFileNames.normalise(longName);
        assertEquals(150, cut.length());
        assertTrue(cut.endsWith(".docx"));
    }

    @Test
    @DisplayName("Filesystem storage keeps content below its root and refuses keys that are not its own")
    void filesystemStorage(@TempDir Path root) throws Exception {
        var storage = new FileSystemBlobStorage(root);
        String contentId = "0123456789abcdef".repeat(2);
        storage.write(contentId, new byte[]{1, 2, 3});
        assertArrayEquals(new byte[]{1, 2, 3}, storage.read(contentId));
        assertTrue(Files.exists(root.resolve("01").resolve(contentId)));
        assertThrows(IllegalArgumentException.class, () -> storage.read("../../etc/passwd"));
        assertThrows(IllegalArgumentException.class, () -> storage.write("../escape", new byte[]{1}));
        storage.delete(contentId);
        assertFalse(Files.exists(root.resolve("01").resolve(contentId)));
    }
}
