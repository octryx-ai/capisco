/**
 * Senders for the host's transactional outbox: a {@link ai.octryx.capisco.moduleapi.channel.MessageChannel} sends one
 * queued message and reports per recipient. Leases, retries with backoff and the uncertain state are the host's job.
 */
package ai.octryx.capisco.moduleapi.channel;
