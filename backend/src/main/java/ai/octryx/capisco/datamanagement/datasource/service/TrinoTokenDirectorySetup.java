package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.security.AllowedDirectory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Hands the operator's Trino token directory to {@link TrinoAccess} at startup; empty keeps token files off. */
@Component
public class TrinoTokenDirectorySetup {

    public TrinoTokenDirectorySetup(@Value("${app.datasources.trino-token-directory:}") String directory) {
        TrinoAccess.allowTokenDirectory(AllowedDirectory.of(directory, TrinoAccess.TOKEN_DIRECTORY_SETTING));
    }
}
