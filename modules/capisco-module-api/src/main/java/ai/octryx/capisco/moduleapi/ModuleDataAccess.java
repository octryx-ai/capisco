package ai.octryx.capisco.moduleapi;

import java.util.List;
import java.util.Map;

/**
 * How a module reads from a bound data source: SQL in, rows out, with the platform's tenant condition appended.
 * A statement whose top-level table carries no tenant is refused rather than run unfiltered; reads only.
 */
public interface ModuleDataAccess {

    /**
     * @param parameters named parameters, {@code :name} in the SQL. Values
     *        travel as parameters and never as text - a module that formats a
     *        value into the statement has left this contract.
     */
    <T> List<T> query(String sql, Map<String, ?> parameters, ModuleRowMapper<T> mapper);

    /** Every row, for a reader that groups rather than builds a list. */
    void forEachRow(String sql, Map<String, ?> parameters, ModuleRowHandler handler);

    /** The rows as maps, column name to value - for the few reads with no shape of their own. */
    List<Map<String, Object>> rows(String sql, Map<String, ?> parameters);

    /**
     * The first column of the first row, or {@code null} when there is no row. Reads are restricted to what the caller
     * may see, so a by-id read of another tenant's row also returns {@code null}.
     */
    <T> T value(String sql, Map<String, ?> parameters, Class<T> type);
}
