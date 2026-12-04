package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.service.TrinoAccess;
import ai.octryx.capisco.environment.EnvironmentVariableService;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Types;

/** JDBC connections for metadata reads; ${NAME} references are resolved only here, at connect time. */
class MetadataJdbc {

    private final EnvironmentVariableService variables;

    MetadataJdbc(EnvironmentVariableService variables) {
        this.variables = variables;
    }

    /** Opens a connection with the given password, or the stored one (Trino token files need none). */
    Connection connect(DataSource dataSource, String password) throws ClassNotFoundException, SQLException {
        Class.forName(dataSource.getDriverClass());
        String connectionPassword;
        if (password != null && !password.isEmpty()) {
            connectionPassword = password;
        } else {
            connectionPassword = dataSource.getPassword();
            if ((connectionPassword == null || connectionPassword.isEmpty())
                    && !TrinoAccess.usesTokenFile(dataSource)) {
                throw new SQLException("No password available for database connection");
            }
        }
        return TrinoAccess.open(dataSource, variables::resolve,
                variables.resolve(dataSource.getConnectionUrl()), variables.resolve(dataSource.getUsername()),
                variables.resolve(connectionPassword));
    }

    /** The authenticated username, or 'system'. */
    String currentUsername() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.isAuthenticated()
               ? authentication.getName() : "system";
    }

    /** The name of a JDBC type code. */
    static String dataTypeName(int sqlType) {
        switch (sqlType) {
            case Types.INTEGER: return "INTEGER";
            case Types.VARCHAR: return "VARCHAR";
            case Types.CHAR: return "CHAR";
            case Types.NUMERIC: return "NUMERIC";
            case Types.DECIMAL: return "DECIMAL";
            case Types.DOUBLE: return "DOUBLE";
            case Types.FLOAT: return "FLOAT";
            case Types.DATE: return "DATE";
            case Types.TIME: return "TIME";
            case Types.TIMESTAMP: return "TIMESTAMP";
            case Types.BOOLEAN: return "BOOLEAN";
            case Types.BLOB: return "BLOB";
            case Types.CLOB: return "CLOB";
            default: return "UNKNOWN";
        }
    }
}
