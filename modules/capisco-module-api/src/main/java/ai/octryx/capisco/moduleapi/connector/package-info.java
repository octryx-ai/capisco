/**
 * Connector types contributed by modules: implement {@link ai.octryx.capisco.moduleapi.connector.Connector} and a {@link ai.octryx.capisco.moduleapi.connector.ConnectorProvider} named in {@code META-INF/services}, discovered only via {@link java.util.ServiceLoader}.
 * A connector reaches its target only through {@link ai.octryx.capisco.moduleapi.connector.ConnectorTarget#send}, never returns a secret, fails closed and raises {@link ai.octryx.capisco.moduleapi.connector.ConnectorException}s.
 */
package ai.octryx.capisco.moduleapi.connector;
