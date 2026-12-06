/**
 * Host services for messaging modules: {@link ai.octryx.capisco.moduleapi.messaging.MessagingHost} gives inbound
 * adapters, channels and workflow extensions the conversation store, the outbox and workflow triggers.
 * All of them check tenant and workspace on the host side; a module never reaches conversation tables itself.
 */
package ai.octryx.capisco.moduleapi.messaging;
