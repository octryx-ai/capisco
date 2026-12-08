package ai.octryx.capisco.telemetry;

import ai.octryx.capisco.appbuilder.provider.PageDataProvider;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Column;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Param;
import ai.octryx.capisco.moduleapi.telemetry.TelemetryReader;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * One telemetry view as a page data provider ({@code telemetry.logs}, {@code telemetry.trace} ...): resolves the
 * source the page names and answers the view's rows. A source that lacks the shape answers a clear error.
 */
public class TelemetryProvider implements PageDataProvider {

    /** What a view reads from a source. */
    @FunctionalInterface
    public interface View {
        PageProviderContract.Rows read(TelemetryReader reader, Map<String, String> params, int limit);
    }

    static final Param SOURCE = new Param("source", true, "Source (dataset:<name> or connector:<target>)", null, 200);
    static final List<Param> WINDOW = List.of(new Param("from", false, "From (ISO, epoch ms or -15m)", null, 40),
            new Param("to", false, "To (ISO, epoch ms or now)", null, 40));
    static final List<Param> FILTERS = List.of(new Param("q", false, "Search text", null, 200),
            new Param("include", false, "Only these values (JSON: field to values)", null, 4000),
            new Param("exclude", false, "Not these values (JSON: field to values)", null, 4000));

    private final String id;
    private final String label;
    private final String description;
    private final List<Column> columns;
    private final List<Param> params;
    private final View view;
    private final TelemetrySources sources;

    public TelemetryProvider(String id, String label, String description, List<Column> columns, List<Param> own,
                             boolean windowed, boolean filtered, View view, TelemetrySources sources) {
        this.id = id;
        this.label = label;
        this.description = description;
        this.columns = columns;
        List<Param> all = new ArrayList<>();
        all.add(SOURCE);
        if (windowed) all.addAll(WINDOW);
        if (filtered) all.addAll(FILTERS);
        all.addAll(own);
        this.params = List.copyOf(all);
        this.view = view;
        this.sources = sources;
    }

    @Override public String id() { return id; }

    @Override public String label() { return label; }

    @Override public String description() { return description; }

    @Override public List<Column> columns() { return columns; }

    @Override public List<Param> params() { return params; }

    @Override public Optional<String> unavailableReason() { return Optional.empty(); }

    @Override public long minRefreshMs() { return 2000; }

    /** The page chooses the source; a viewer cannot point the query at another one. */
    @Override public java.util.Set<String> pinnedParams() { return java.util.Set.of("source"); }

    @Override
    public PageProviderContract.Rows read(Map<String, String> params, int limit) {
        return read(params, limit, null);
    }

    @Override
    public PageProviderContract.Rows read(Map<String, String> params, int limit, Long pageId) {
        TelemetryReader reader = sources.reader(params.get("source"), pageId);
        try {
            return view.read(reader, params, limit);
        } catch (UnsupportedOperationException missingShape) {
            throw new IllegalArgumentException(missingShape.getMessage());
        }
    }
}
