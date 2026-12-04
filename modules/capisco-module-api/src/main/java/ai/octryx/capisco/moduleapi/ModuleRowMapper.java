package ai.octryx.capisco.moduleapi;

import java.sql.ResultSet;
import java.sql.SQLException;

/**
 * Turns one row into one object, using only the JDK's {@link ResultSet} so the module contract carries no Spring.
 * There is deliberately no row number.
 */
@FunctionalInterface
public interface ModuleRowMapper<T> {

    /** The cursor stands on the row; do not advance it. */
    T map(ResultSet row) throws SQLException;
}
