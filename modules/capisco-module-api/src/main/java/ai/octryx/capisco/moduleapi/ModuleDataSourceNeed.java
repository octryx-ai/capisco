package ai.octryx.capisco.moduleapi;

/**
 * One data source a module needs, stated as a logical key the operator binds, never an environment-specific name.
 *
 * @param key         stable logical name, unique across all modules of an installation, e.g. {@code "sales-reporting"}
 * @param description what the module expects to find there, in the words of the person picking the data source
 */
public record ModuleDataSourceNeed(String key, String description) {
}
