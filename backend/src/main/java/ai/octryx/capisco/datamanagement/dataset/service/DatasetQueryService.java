package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.dataset.dto.DatasetColumnDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryRequestDTO;
import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.model.DatasetColumn;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetColumnRepository;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.QueryLogRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import ai.octryx.capisco.datamanagement.datasource.service.PooledDataSourceProvider;
import ai.octryx.capisco.querymonitor.service.MonitoredJdbc;
import ai.octryx.capisco.querymonitor.service.TraceService;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class DatasetQueryService {
    private static final Logger logger = LoggerFactory.getLogger(DatasetQueryService.class);

    /** Hard upper bound for every query (even when the caller gives none). */
    @Value("${dataset.query.max-rows:20000}")
    private int maxRows = 20000;

    /** Rows the driver fetches per round trip - caps the peak in the heap. */
    @Value("${dataset.query.fetch-size:500}")
    private int fetchSize = 500;

    private final DatasetRepository datasetRepository;
    private final DatasetColumnRepository columnRepository;
    private final UserContextService userContextService;
    private final SQLQueryModifier sqlQueryModifier;
    private final ai.octryx.capisco.tenant.TenantFilterService tenantFilterService;
    private final MonitoredJdbc monitored;
    private final TraceService tracing;
    private final DatasetQueryRunner runner;
    /** Column names of query results register themselves for a translated label (field.<name>). */
    private ai.octryx.capisco.i18n.sync.TextRegistry textRegistry;

    private DatasetAccessGuard accessGuard = DatasetAccessGuard.OPEN;

    /** The dataset access list; always set in the application, tests that build the service by hand keep OPEN. */
    @org.springframework.beans.factory.annotation.Autowired
    public void setAccessGuard(DatasetAccessGuard accessGuard) {
        this.accessGuard = accessGuard;
    }

    public void setTextRegistry(ai.octryx.capisco.i18n.sync.TextRegistry textRegistry) {
        this.textRegistry = textRegistry;
    }

    @Autowired
    public DatasetQueryService(
            DatasetRepository datasetRepository,
            DatasetColumnRepository columnRepository,
            QueryLogRepository queryLogRepository,
            UserContextService userContextService,
            SQLQueryModifier sqlQueryModifier,
            ai.octryx.capisco.tenant.TenantFilterService tenantFilterService,
            DirectQueryService directQueries,
            MonitoredJdbc monitored,
            PooledDataSourceProvider pools,
            TraceService tracing) {
        this.datasetRepository = datasetRepository;
        this.columnRepository = columnRepository;
        this.userContextService = userContextService;
        this.sqlQueryModifier = sqlQueryModifier;
        this.tenantFilterService = tenantFilterService;
        this.monitored = monitored;
        this.tracing = tracing;
        this.runner = new DatasetQueryRunner(queryLogRepository, directQueries, monitored, pools,
                () -> maxRows, () -> fetchSize);
    }

    /** Get all active columns for a dataset */
    @Transactional(readOnly = true)
    public List<DatasetColumnDTO> getActiveColumns(Long datasetId) {
        Dataset dataset =
                datasetRepository
                        .findById(datasetId)
                        .orElseThrow(
                                () ->
                                        new EntityNotFoundException(
                                                "Dataset not found with id: " + datasetId));
        accessGuard.require(datasetId, DatasetAccessGuard.Need.READ);

        return columnRepository.findAllByDatasetId(datasetId).stream()
                .filter(DatasetColumn::isActive)
                .map(DatasetColumnDTO::new)
                .collect(Collectors.toList());
    }

    /** Execute a SELECT query on a dataset with ACL and RLS security checks */
    @Transactional
    public QueryResultDTO executeQuery(Long datasetId, QueryRequestDTO queryRequest) {
        Dataset dataset =
                datasetRepository
                        .findById(datasetId)
                        .orElseThrow(
                                () ->
                                        new EntityNotFoundException(
                                                "Dataset not found with id: " + datasetId));

        tracing.point("dataset.load");
        // ACL Check - Verify user has access to datasets
        if (!userContextService.hasDatasetAccess()) {
            String userSummary = userContextService.getCurrentUserAccessSummary();
            logger.warn("Access denied for dataset query. User context: {}", userSummary);
            throw new AccessDeniedException("Insufficient permissions to access datasets");
        }
        accessGuard.require(datasetId, DatasetAccessGuard.Need.READ);

        tracing.point("acl.check");
        // Security validation
        StatementKind kind = validateFor(queryRequest.getQuery(), dataset);
        if (kind == StatementKind.EXPLAIN && !userContextService.isCurrentUserAdmin()) {
            // A plan is not a result, but it is not nothing either: it names the tables and indexes
            // behind the dataset, and its row estimates are the estimates for the WHOLE table -
            // before the tenant condition.
            throw new AccessDeniedException(
                    "EXPLAIN shows the query plan including table names and row estimates"
                    + " across all tenants and is reserved for administrators.");
        }
        Object[] parameter = checkParameters(queryRequest.getQuery(), queryRequest.getParams());
        tracing.point("query.validate");

        // Set defaults - only use user-provided limits, but never unlimited:
        // without an upper bound the driver pulls the complete table into the heap
        // and takes the whole application down (OutOfMemoryError, the Tomcat poller dies).
        Integer limit = capLimit(queryRequest.getLimit());
        int offset = queryRequest.getOffset() != null ? queryRequest.getOffset() : 0;

        long startTime = System.currentTimeMillis();
        String finalQuery = tenantFilter(applyRowLevelSecurity(queryRequest.getQuery()), dataset);
        tracing.point("rls.apply");

        // Record the origin: on a finding, "some query was slow" is worthless - one needs the
        // dataset it came through.
        if (!keepOrigin(QueryMonitorService.origin())) {
            String queryName=queryRequest.getQueryName(),componentId=queryRequest.getComponentId();
            if(queryName!=null && !queryName.isBlank() || componentId!=null && !componentId.isBlank()) {
                String label=(queryName!=null?queryName:componentId).replaceAll("[\\r\\n]"," ");
                if(label.length()>100)label=label.substring(0,100);
                QueryMonitorService.setOrigin(
                        "PAGE_QUERY",
                        "Page "
                                + queryRequest.getPageId()
                                + " / "
                                + label
                                + " · Dataset "
                                + dataset.getId()
                                + " ("
                                + dataset.getName()
                                + ")");
            } else
                QueryMonitorService.setOrigin(
                        "DATASET", "Dataset " + dataset.getId() + " (" + dataset.getName() + ")");
        }
        long jdbcStartedAt = 0;
        long jdbcBudgetMs = 0;
        try {
            List<DataSource> allDataSources = dataset.getAllDataSources();
            tracing.point("datasources.resolve");

            if (allDataSources.isEmpty()) {
                throw new RuntimeException("No data sources configured for dataset");
            }

            // If only one datasource, use the existing single-datasource logic
            if (allDataSources.size() == 1) {
                DataSource dataSource = allDataSources.get(0);

                // Check if this is an external database
                if (dataSource.isExternalDatabase()) {
                    // This path takes no query parameters. Better to abort loudly
                    // than to write the value into the text - which is exactly
                    // what this field is meant to prevent.
                    if (parameter.length > 0) {
                        throw new IllegalArgumentException(
                                "This external data source cannot take query parameters.");
                    }
                    return runner.executeExternal(dataSource, finalQuery, limit, offset, dataset, startTime);
                } else {
                    // Create data source connection for internal databases
                    JdbcTemplate jdbcTemplate = runner.createJdbcTemplate(dataSource);
                    Integer timeoutSeconds = timeoutSeconds(queryRequest.getTimeoutMs());
                    if (timeoutSeconds != null) jdbcTemplate.setQueryTimeout(timeoutSeconds);
                    tracing.point("connection.acquire");

                    // Execute query with limit
                    String limitedQuery = addLimitToQuery(finalQuery, limit, offset);
                    jdbcBudgetMs = jdbcTemplate.getQueryTimeout() * 1000L;
                    jdbcStartedAt = System.nanoTime();
                    var result = monitored.queryWithMetadata(
                            jdbcTemplate, dataSource.getId(), dataSource.getName(), limitedQuery, parameter);
                    List<Map<String, Object>> rows = result.rows();
                    List<String> columns = result.columns();
                    // In the background, once per name: the page shows the label, viewing it writes nothing.
                    if (textRegistry != null) textRegistry.registerFields(columns);

                    // Check if there are more rows (only if limit was specified)
                    boolean hasMore = limit != null && rows.size() == limit;

                    long executionTime = System.currentTimeMillis() - startTime;

                    tracing.point("query.execute");
                    runner.logQuery(dataset, finalQuery, rows.size(), executionTime, true, null);

                    return new QueryResultDTO(
                        columns,
                        rows,
                        rows.size(),
                        (int) executionTime,
                        finalQuery,
                        hasMore
                    );
                }
            } else {
                // Several data sources are merged in Java - there is no common WHERE there,
                // LIMIT/OFFSET acts per source and a COUNT(*) would come back once PER source. A
                // server-side filtered, paged result would therefore be silently wrong here.
                if (parameter.length > 0) {
                    throw new IllegalArgumentException(
                            "This dataset unites several data sources. Their results are"
                            + " merged, there is no common WHERE condition -"
                            + " server-side filtering is not possible here.");
                }
                // Multiple datasources - execute query on all and aggregate results
                return runner.executeMultiSource(allDataSources, finalQuery, limit, offset, dataset, startTime);
            }
        } catch (Exception e) {
            // Freeze the observed JDBC interval before logging/persisting the failure.
            long jdbcElapsedMs = jdbcStartedAt == 0 ? 0 : (System.nanoTime() - jdbcStartedAt) / 1_000_000;
            long executionTime = System.currentTimeMillis() - startTime;
            logger.error("Error executing query on dataset {}: {}", datasetId, e.getMessage(), e);

            runner.logQuery(dataset, finalQuery, 0, executionTime, false, e.getMessage());

            var interruption = QueryInterruptionException.diagnose(e, jdbcBudgetMs, jdbcElapsedMs);
            if (interruption.isPresent()) throw new QueryInterruptionException(interruption.get(), e);
            throw new RuntimeException("Query execution failed: " + e.getMessage(), e);
        } finally {
            // The origin hangs on the thread, and that gets reused - without
            // clearing it the next query on this thread would carry the dataset
            // of the previous one.
            QueryMonitorService.clearOrigin();
        }
    }

    /** May the origin that is already set stay? Only for a page check. */
    static boolean keepOrigin(QueryMonitorService.Origin present) {
        return present != null && QueryMonitorService.ORIGIN_PAGE_CHECK.equals(present.kind());
    }

    /**
     * Appends the tenant scope of the logged-in user to the query. Server-side and independently of
     * what stands in the page: the page author can neither forget nor bypass the separation.
     */
    String tenantFilter(String query, Dataset dataset) {
        // Pass the data source itself in, not its column: which column it is and
        // what an empty field means is decided by the filter service for ALL
        // paths alike - see TenantFilterService.
        return tenantFilterService.apply(query,
                dataset != null ? dataset.getDataSource() : null,
                ai.octryx.capisco.tenant.TenantFilterService.Mode.AUTOMATIC);
    }

    /** Apply Row-Level Security (RLS) to a query */
    private String applyRowLevelSecurity(String originalQuery) {
        // The summary fetches user, roles, groups AND clauses - only for one log
        // line. So build it only when it is actually written.
        if (logger.isDebugEnabled()) {
            logger.debug(
                    "Applying RLS for user: {}", userContextService.getCurrentUserAccessSummary());
        }

        // Check if current user is ADMIN - ADMINs bypass RLS
        if (userContextService.isCurrentUserAdmin()) {
            logger.info("User has ADMIN role, bypassing Row-Level Security");
            return originalQuery;
        }

        // Get RLS clauses from user's groups
        List<String> rlsClauses = userContextService.getCurrentUserRlsClauses();

        if (rlsClauses.isEmpty()) {
            logger.info("No RLS clauses found for user, query unchanged");
            return originalQuery;
        }

        // Validate RLS clauses for security
        if (!sqlQueryModifier.areValidRlsClauses(rlsClauses)) {
            logger.error("Invalid RLS clauses detected for user: {}", rlsClauses);
            throw new RuntimeException("Invalid Row-Level Security configuration");
        }

        // Inject RLS clauses into the query
        try {
            String modifiedQuery = sqlQueryModifier.injectRlsClauses(originalQuery, rlsClauses);
            logger.info("Applied {} RLS clauses to query", rlsClauses.size());
            logger.debug("RLS clauses applied: {}", rlsClauses);
            return modifiedQuery;
        } catch (Exception e) {
            logger.error("Failed to apply RLS to query: {}", e.getMessage(), e);
            throw new RuntimeException("Failed to apply Row-Level Security: " + e.getMessage(), e);
        }
    }

    /** What a query turned out to be; everything else is refused. Public because the workbench asks the same. */
    public enum StatementKind {
        /** {@code SELECT ...} or {@code WITH ... SELECT ...} - reads rows. */
        READ,
        /** {@code EXPLAIN <read>} - asks the planner, reads no rows. */
        EXPLAIN
    }

    /** The barrier that keeps a page author from writing through a tile; says what the query is. */
    public StatementKind validateQuery(String query) {
        return QueryStatements.validate(query);
    }

    /** The barrier for one literal dialect (backslash escapes or not). */
    public StatementKind validateQuery(String query, boolean backslash) {
        return QueryStatements.validate(query, backslash);
    }

    /** The statement with a LIMIT no larger than {@code dataset.query.max-rows}. */
    public String limited(String query, Integer limit, int offset) {
        return QueryStatements.addLimit(query, capLimit(limit), offset);
    }

    /** Read with the literal dialect of the dataset's sources; mixed or unknown sources are checked both ways. */
    static StatementKind validateFor(String query, Dataset dataset) {
        java.util.Set<Boolean> dialects = dataset == null ? java.util.Set.of() : dataset.getAllDataSources().stream()
                .map(d -> SqlLexer.backslashDialect(d.getDriverClass(), d.getConnectionUrl()))
                .collect(Collectors.toSet());
        return dialects.size() == 1 ? QueryStatements.validate(query, dialects.iterator().next())
                : QueryStatements.validate(query);
    }

    /** Checks the supplied values against the placeholders in the query. */
    Object[] checkParameters(String query, List<Object> params) {
        return QueryStatements.checkParameters(query, params);
    }

    /** Removes comments and simple strings; only for the check, the original is what runs. */
    String stripCommentsAndLiterals(String query) {
        return QueryStatements.stripCommentsAndLiterals(query);
    }

    private String addLimitToQuery(String query, Integer limit, int offset) {
        return limit == null ? query : QueryStatements.addLimit(query, limit, offset);
    }

    /** Caps every query at {@code dataset.query.max-rows}; null and -1 would otherwise run into the heap limit. */
    Integer capLimit(Integer requested) {
        if (requested == null || requested <= 0) return maxRows;
        return Math.min(requested, maxRows);
    }

    String addLimitToQueryInternal(String query, int limit, int offset) {
        return QueryStatements.addLimit(query, limit, offset);
    }

    /** The caller's budget in whole JDBC seconds: rounded up, at least one, never above the server limit. */
    static Integer timeoutSeconds(Integer timeoutMs) {
        if (timeoutMs == null || timeoutMs <= 0) return null;
        int seconds = (int) Math.ceil(timeoutMs / 1000.0);
        return Math.max(1, Math.min(seconds, DatasetQueryRunner.MAX_EXECUTION_TIME_MS / 1000));
    }
}
