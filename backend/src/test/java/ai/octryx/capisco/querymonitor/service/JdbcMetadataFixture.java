package ai.octryx.capisco.querymonitor.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.QueryLog;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.repository.QueryLogRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.AbstractDataSource;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

/** Real JDBC with observable statement/metadata counts; never a fabricated result. */
public final class JdbcMetadataFixture {
    public final DriverManagerDataSource raw;
    public final AtomicInteger executions = new AtomicInteger();
    public final AtomicInteger metadataReads = new AtomicInteger();
    public final AtomicInteger statementsNoted = new AtomicInteger();
    public final List<String> preparedSql = new CopyOnWriteArrayList<>();
    public final List<QueryLog> logs = new CopyOnWriteArrayList<>();
    public final List<Integer> notedMaxRows = new CopyOnWriteArrayList<>();
    public final List<Integer> notedFetchSizes = new CopyOnWriteArrayList<>();
    public final List<Integer> notedTimeouts = new CopyOnWriteArrayList<>();
    public final javax.sql.DataSource source;
    public final TraceService trace = new TraceService();
    public final QueryLogRepository logRepository;
    public final QueryMonitorService monitor;
    public final MonitoredJdbc monitored;

    public JdbcMetadataFixture(String url, String user, String password) {
        raw = new DriverManagerDataSource(url, user, password);
        source = new AbstractDataSource() {
            @Override public Connection getConnection() throws SQLException { return track(raw.getConnection()); }
            @Override public Connection getConnection(String username, String pass) throws SQLException { return track(raw.getConnection(username, pass)); }
        };
        logRepository = proxy(QueryLogRepository.class, (method, args) -> {
            if (method.equals("save")) { logs.add((QueryLog) args[0]); return args[0]; }
            throw new UnsupportedOperationException(method);
        });
        var dataSources =
                proxy(
                        DataSourceRepository.class,
                        (method, args) -> {
                            if (method.equals("getReferenceById")) {
                                var ds = new DataSource();
                                ds.setId((Long) args[0]);
                                return ds;
                            }
                            throw new UnsupportedOperationException(method);
                        });
        monitor = new QueryMonitorService(logRepository, dataSources, trace, new DataSourceTransactionManager(raw)) {
            @Override public void noteStatement(Running running, Statement statement) {
                statementsNoted.incrementAndGet();
                try {notedMaxRows.add(statement.getMaxRows());notedFetchSizes.add(statement.getFetchSize());notedTimeouts.add(statement.getQueryTimeout());}
                catch (SQLException failure) {throw new IllegalStateException(failure);}
                super.noteStatement(running, statement);
            }
        };
        monitored = new MonitoredJdbc(monitor);
    }

    public JdbcTemplate template() {return new JdbcTemplate(source);}

    @FunctionalInterface public interface Invocation {Object invoke(String method, Object[] args) throws Throwable;}
    @SuppressWarnings("unchecked") public static <T> T proxy(Class<T> type, Invocation call) {
        return (T)
                Proxy.newProxyInstance(
                        type.getClassLoader(),
                        new Class<?>[] {type},
                        (object, method, args) -> {
                            if (method.getName().equals("toString"))
                                return "owned JDBC metadata fixture " + type.getSimpleName();
                            if (method.getName().equals("hashCode"))
                                return System.identityHashCode(object);
                            if (method.getName().equals("equals")) return object == args[0];
                            return call.invoke(method.getName(), args);
                        });
    }

    private Connection track(Connection connection) {
        return (Connection)
                Proxy.newProxyInstance(
                        Connection.class.getClassLoader(),
                        new Class<?>[] {Connection.class},
                        (object, method, args) -> {
                            try {
                                if (method.getName().equals("prepareStatement"))
                                    preparedSql.add((String) args[0]);
                                var result = method.invoke(connection, args);
                                if (method.getName().equals("prepareStatement")
                                        && result instanceof PreparedStatement statement) {
                                    return track(statement);
                                }
                                return result;
                            } catch (InvocationTargetException failure) {
                                throw failure.getCause();
                            }
                        });
    }

    private PreparedStatement track(PreparedStatement statement) {
        return (PreparedStatement)
                Proxy.newProxyInstance(
                        PreparedStatement.class.getClassLoader(),
                        new Class<?>[] {PreparedStatement.class},
                        (object, method, args) -> {
                            try {
                                if (method.getName().equals("executeQuery"))
                                    executions.incrementAndGet();
                                var result = method.invoke(statement, args);
                                return result instanceof ResultSet rows ? track(rows) : result;
                            } catch (InvocationTargetException failure) {
                                throw failure.getCause();
                            }
                        });
    }

    private ResultSet track(ResultSet rows) {
        return (ResultSet) Proxy.newProxyInstance(ResultSet.class.getClassLoader(), new Class<?>[]{ResultSet.class}, (object, method, args) -> {
            try {
                if (method.getName().equals("getMetaData")) metadataReads.incrementAndGet();
                return method.invoke(rows, args);
            } catch (InvocationTargetException failure) {throw failure.getCause();}
        });
    }
}
