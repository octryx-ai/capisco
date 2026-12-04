package ai.octryx.capisco.appbuilder.provider;

import java.util.List;
import java.util.Map;

/** Wire and provider types of the Builder data providers. */
public final class PageProviderContract {

    private PageProviderContract() {}

    public enum ColumnType { string, number, bool, timestamp, json }

    /** {@code label}: English text or an i18n key (see {@code LabelTexts}). */
    public record Column(String name, ColumnType type, String label) {}

    /**
     * {@code label}: English text or an i18n key. {@code options} null = free text (placeholders allowed); otherwise
     * the value must be one of them.
     */
    public record Param(String name, boolean required, String label, List<String> options, int maxLength) {}

    /** What a provider read returns; {@code description} says what was read, for the page author. */
    public record Rows(List<Map<String, Object>> rows, boolean hasMore, String description) {}

    public record ColumnView(String name, String type, String label) {}

    public record ParamView(String name, String type, boolean required, String label, List<String> options) {}

    public record Descriptor(String id, String label, String description, boolean available,
                             String unavailableReason, List<ColumnView> columns, List<ParamView> params,
                             long minRefreshMs) {}

    public record QueryRequest(Long pageId, String queryName, Map<String, Object> params, Integer limit) {}
}
