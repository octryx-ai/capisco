package ai.octryx.capisco.moduleapi.connector;

import java.util.List;

/**
 * A declared parameter of an operation.
 *
 * @param label     English text or an i18n key
 * @param options   null = free text (page placeholders allowed); otherwise the value must be one of them
 * @param maxLength longest accepted value
 */
public record ConnectorParam(String name, boolean required, String label, List<String> options, int maxLength) {}
