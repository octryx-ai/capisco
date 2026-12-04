package ai.octryx.capisco.datamanagement.datasource.service;

import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

/** A date is a day, a ClickHouse time is the instant ClickHouse stores - whatever the JVM's zone. */
class JdbcResultReaderTest {

    /** One column of a result set: what getObject() returns, the typed values, and the type name. */
    private static ResultSet column(String typeName, Object plain, Instant instant, LocalDate date) {
        ResultSetMetaData meta = (ResultSetMetaData) Proxy.newProxyInstance(ResultSetMetaData.class.getClassLoader(),
                new Class<?>[]{ResultSetMetaData.class}, (p, m, a) -> m.getName().equals("getColumnTypeName") ? typeName : null);
        return (ResultSet) Proxy.newProxyInstance(ResultSet.class.getClassLoader(), new Class<?>[]{ResultSet.class}, (p, m, a) -> {
            if (m.getName().equals("getMetaData")) return meta;
            if (m.getName().equals("getObject") && a.length == 1) return plain;
            if (m.getName().equals("getObject") && a[1] == Instant.class) return instant;
            if (m.getName().equals("getObject") && a[1] == LocalDate.class) return date;
            throw new UnsupportedOperationException(m.getName());
        });
    }

    @Test
    void clickHouseTimeIsTheStoredInstantNotTheJvmWallClock() throws Exception {
        Instant stored = Instant.parse("2026-10-25T21:17:55Z");
        // what the driver's getObject() gives in a Europe/Paris JVM: the same wall clock, one hour early
        Timestamp shifted = Timestamp.from(Instant.parse("2026-10-25T20:17:55Z"));
        Object value = JdbcResultReader.read(column("Nullable(DateTime64(3, 'UTC'))", shifted, stored, null), 1);
        assertThat(((Timestamp) value).toInstant()).isEqualTo(stored);
    }

    @Test
    void clickHouseDateIsADayWithoutTime() throws Exception {
        Object value = JdbcResultReader.read(column("Date", java.sql.Date.valueOf("2025-12-17"), null,
                LocalDate.parse("2025-12-17")), 1);
        assertThat(value).isEqualTo(LocalDate.parse("2025-12-17"));
    }

    @Test
    void postgresDateIsADayToo() throws Exception {
        assertThat(JdbcResultReader.read(column("date", java.sql.Date.valueOf("2026-10-26"), null, null), 1))
                .isEqualTo(LocalDate.parse("2026-10-26"));
    }

    @Test
    void otherDriversAndOtherTypesStayAsTheyWere() throws Exception {
        Timestamp postgres = Timestamp.from(Instant.parse("2026-10-25T21:17:55Z"));
        assertThat(JdbcResultReader.read(column("timestamptz", postgres, null, null), 1)).isSameAs(postgres);
        assertThat(JdbcResultReader.read(column("String", "x", null, null), 1)).isEqualTo("x");
        assertThat(JdbcResultReader.read(column("DateTime", null, null, null), 1)).isNull();
    }
}
