/**
 * Long-running inbound adapters: the host keeps the accounts, takes a lease per account so only one instance reads it,
 * polls the open session, records health and backs off after failures.
 * An adapter only fetches and hands messages to {@link ai.octryx.capisco.moduleapi.messaging.ConversationGateway}.
 */
package ai.octryx.capisco.moduleapi.inbound;
