package ai.octryx.capisco.moduleapi;

import java.sql.ResultSet;
import java.sql.SQLException;

/**
 * Sees every row and returns nothing - for a reader that collects into a map
 * instead of producing a list, e.g. children grouped by their parent's id.
 *
 * <p>The counterpart to Spring's {@code RowCallbackHandler}, in the SPI's own
 * terms and for the same reason as {@link ModuleRowMapper}.
 */
@FunctionalInterface
public interface ModuleRowHandler {

    void row(ResultSet row) throws SQLException;
}
