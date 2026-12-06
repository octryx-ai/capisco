package ai.octryx.capisco.moduleapi.inbound;

import java.util.Optional;

/**
 * One configured account of an inbound adapter, as the host hands it to {@link InboundAdapter#open}. Settings come
 * with variable references resolved on every read, so a changed secret takes effect without a restart.
 */
public interface AdapterAccount {

    long id();

    String name();

    String adapterType();

    /** The tenant new conversations of this account belong to; null for an installation without tenants. */
    Long tenantId();

    /** The workspace that owns this account's conversations. */
    Long workspaceId();

    /** A setting of the account form with {@code ${NAME}} references resolved; empty when not set. */
    Optional<String> setting(String name);

    /** Durable adapter state such as a read cursor; empty when never saved. */
    Optional<String> cursor(String key);

    /** Saves adapter state at once, in its own transaction. */
    void saveCursor(String key, String value);
}
