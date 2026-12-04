package ai.octryx.capisco.moduleapi.connector;

/**
 * A result column of a READ operation.
 *
 * @param label English text or an i18n key
 */
public record ConnectorColumn(String name, ColumnType type, String label) {}
