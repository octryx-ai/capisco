package ai.octryx.capisco.datamanagement.datasource.service;

import org.springframework.jdbc.core.ColumnMapRowMapper;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;

/**
 * Date and time values of query results as what they are, independent of the JVM's time zone. A
 * date is a day ({@code LocalDate}, "2025-12-17"), for every database.
 */
public final class JdbcResultReader {

    private JdbcResultReader() {}

    /** The value of one column, with dates as days and ClickHouse times corrected. */
    public static Object read(ResultSet rs, int column) throws SQLException {
        Object value = rs.getObject(column);
        if (value instanceof java.sql.Date date) return date.toLocalDate();
        if (!(value instanceof Timestamp)) return value;
        // Recognised by ClickHouse's own type names ("DateTime64(3, 'UTC')"); PostgreSQL says "timestamp(tz)".
        // The result set itself may be a pool proxy, so its class says nothing.
        if (!baseType(rs.getMetaData().getColumnTypeName(column)).startsWith("DateTime")) return value;
        Instant instant = rs.getObject(column, Instant.class);
        return instant == null ? null : Timestamp.from(instant);
    }

    /** "LowCardinality(Nullable(DateTime64(3, 'UTC')))" -> "DateTime64(3, 'UTC')". */
    static String baseType(String type) {
        String t = type == null ? "" : type.trim();
        for (String wrapper : new String[]{"LowCardinality(", "Nullable("}) {
            if (t.startsWith(wrapper) && t.endsWith(")")) t = t.substring(wrapper.length(), t.length() - 1).trim();
        }
        return t;
    }

    /** Spring's column map, with the corrected values. */
    public static final class RowMapper extends ColumnMapRowMapper {
        @Override
        protected Object getColumnValue(ResultSet rs, int index) throws SQLException {
            return read(rs, index);
        }
    }
}
