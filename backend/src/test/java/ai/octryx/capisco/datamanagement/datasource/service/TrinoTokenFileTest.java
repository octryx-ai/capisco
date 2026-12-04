package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.security.AllowedDirectory;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.SQLException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** A data source token file can never be a server file such as /proc/self/environ. */
class TrinoTokenFileTest {

    @AfterEach
    void reset() {
        TrinoAccess.allowTokenDirectory(AllowedDirectory.of(null, TrinoAccess.TOKEN_DIRECTORY_SETTING));
    }

    @Test
    void offUnlessTheOperatorSetsADirectory(@TempDir Path dir) throws Exception {
        Path token = Files.writeString(dir.resolve("token"), "abc");
        TrinoAccess.allowTokenDirectory(AllowedDirectory.of("", TrinoAccess.TOKEN_DIRECTORY_SETTING));
        assertThrows(SQLException.class, () -> TrinoAccess.readToken(token.toString()));
    }

    @Test
    void procEnvironIsRefusedEvenWithADirectory(@TempDir Path dir) {
        TrinoAccess.allowTokenDirectory(AllowedDirectory.of(dir.toString(), TrinoAccess.TOKEN_DIRECTORY_SETTING));
        assertThrows(SQLException.class, () -> TrinoAccess.readToken("/proc/self/environ"));
        assertThrows(SQLException.class, () -> TrinoAccess.readToken("/etc/hosts"));
    }

    @Test
    void aTokenInsideTheDirectoryIsRead(@TempDir Path dir) throws Exception {
        Files.writeString(dir.resolve("token"), "abc\n");
        TrinoAccess.allowTokenDirectory(AllowedDirectory.of(dir.toString(), TrinoAccess.TOKEN_DIRECTORY_SETTING));
        assertEquals("abc", TrinoAccess.readToken("token"));
    }
}
