package ai.octryx.capisco.messaging.inbound;

import ai.octryx.capisco.environment.EnvironmentVariableService;
import ai.octryx.capisco.moduleapi.inbound.AdapterAccount;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Map;
import java.util.Optional;

/**
 * An account as an adapter sees it. Variable references are resolved on every read; a reference without a value
 * stays as written, so the adapter fails visibly instead of connecting with an empty secret.
 */
final class AccountHandle implements AdapterAccount {

    private final InboundAccount account;
    private final Map<String, String> settings;
    private final EnvironmentVariableService variables;
    private final InboundCursorRepository cursors;
    private final TransactionTemplate writes;

    AccountHandle(InboundAccount account, Map<String, String> settings, EnvironmentVariableService variables,
                  InboundCursorRepository cursors, TransactionTemplate writes) {
        this.account = account;
        this.settings = Map.copyOf(settings);
        this.variables = variables;
        this.cursors = cursors;
        this.writes = writes;
    }

    @Override public long id() { return account.getId(); }

    @Override public String name() { return account.getName(); }

    @Override public String adapterType() { return account.getAdapterType(); }

    @Override public Long tenantId() { return account.getTenantId(); }

    @Override public Long workspaceId() { return account.getWorkspaceId(); }

    @Override
    public Optional<String> setting(String name) {
        String raw = settings.get(name);
        if (raw == null) return Optional.empty();
        return Optional.ofNullable(variables == null ? raw : variables.resolve(raw));
    }

    @Override
    public Optional<String> cursor(String key) {
        return cursors.findByAccountIdAndCursorKey(account.getId(), key).map(InboundCursor::getCursorValue);
    }

    @Override
    public void saveCursor(String key, String value) {
        if (key == null || key.isBlank() || key.length() > 120) throw new IllegalArgumentException("Invalid cursor key");
        writes.executeWithoutResult(s -> {
            InboundCursor cursor = cursors.findByAccountIdAndCursorKey(account.getId(), key).orElseGet(() -> {
                InboundCursor fresh = new InboundCursor();
                fresh.setAccountId(account.getId());
                fresh.setCursorKey(key);
                return fresh;
            });
            cursor.setCursorValue(value);
            cursors.save(cursor);
        });
    }
}
