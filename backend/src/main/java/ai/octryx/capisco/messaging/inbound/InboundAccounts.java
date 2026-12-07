package ai.octryx.capisco.messaging.inbound;

import ai.octryx.capisco.moduleapi.inbound.InboundAdapter;
import ai.octryx.capisco.moduleapi.messaging.SettingField;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Administration of inbound accounts. Settings are checked against the adapter's form: required fields, options,
 * numbers, and secrets that must be a single variable reference, never a value.
 */
@Service
@Transactional
public class InboundAccounts {

    public record AccountRequest(String adapterType, String name, Long tenantId, Long workspaceId, boolean enabled,
                                 Map<String, String> settings) {
    }

    static final Pattern VARIABLE_REFERENCE = Pattern.compile("\\$\\{[A-Za-z0-9_.\\-]+}");
    private static final int MAX_VALUE = 2000;

    private final InboundAccountRepository accounts;
    private final InboundCursorRepository cursors;
    private final InboundAdapters adapters;
    private final ObjectMapper json;
    private Clock clock = Clock.systemUTC();

    public InboundAccounts(InboundAccountRepository accounts, InboundCursorRepository cursors,
                           InboundAdapters adapters, ObjectMapper json) {
        this.accounts = accounts;
        this.cursors = cursors;
        this.adapters = adapters;
        this.json = json;
    }

    void useClock(Clock clock) {
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<InboundAccount> list() {
        return accounts.findAllByOrderByNameAsc();
    }

    @Transactional(readOnly = true)
    public InboundAccount get(long id) {
        return accounts.findById(id).orElseThrow(() -> new NoSuchElementException("inbound.unknownAccount"));
    }

    public InboundAccount create(AccountRequest request, String username) {
        InboundAccount account = new InboundAccount();
        account.setCreatedBy(username);
        account.setCreatedAt(clock.instant());
        return save(account, request);
    }

    public InboundAccount update(long id, AccountRequest request) {
        return save(get(id), request);
    }

    public void delete(long id) {
        cursors.deleteByAccountId(id);
        accounts.deleteById(id);
    }

    /** Enabling resets the backoff, so a fixed account is tried at once. */
    public InboundAccount setEnabled(long id, boolean enabled) {
        InboundAccount account = get(id);
        account.setEnabled(enabled);
        account.setHealth(enabled ? AdapterHealth.WAITING : AdapterHealth.STOPPED);
        account.setConsecutiveFailures(0);
        account.setNextAttemptAt(null);
        account.setUpdatedAt(clock.instant());
        return accounts.save(account);
    }

    /** The stored settings, references unresolved. */
    public Map<String, String> settingsOf(InboundAccount account) {
        if (account.getSettings() == null || account.getSettings().isBlank()) return Map.of();
        try {
            return json.readValue(account.getSettings(), new TypeReference<LinkedHashMap<String, String>>() {});
        } catch (Exception e) {
            return Map.of();
        }
    }

    private InboundAccount save(InboundAccount account, AccountRequest request) {
        InboundAdapter adapter = adapters.find(request.adapterType())
                .orElseThrow(() -> new IllegalArgumentException("Unknown adapter type: " + request.adapterType()));
        String name = request.name() == null ? "" : request.name().strip();
        if (name.isEmpty() || name.length() > 200) throw new IllegalArgumentException("A name is required");
        Map<String, String> settings = validated(adapter.settings(), request.settings());
        account.setAdapterType(adapter.type());
        account.setName(name);
        account.setTenantId(request.tenantId());
        account.setWorkspaceId(request.workspaceId());
        try {
            account.setSettings(json.writeValueAsString(settings));
        } catch (Exception e) {
            throw new IllegalArgumentException("Settings could not be stored", e);
        }
        account.setEnabled(request.enabled());
        account.setHealth(request.enabled() ? AdapterHealth.WAITING : AdapterHealth.STOPPED);
        account.setConsecutiveFailures(0);
        account.setNextAttemptAt(null);
        account.setUpdatedAt(clock.instant());
        return accounts.save(account);
    }

    public static Map<String, String> validated(List<SettingField> fields, Map<String, String> given) {
        Map<String, String> input = given == null ? Map.of() : given;
        Map<String, SettingField> byName = new LinkedHashMap<>();
        fields.forEach(f -> byName.put(f.name(), f));
        for (String key : input.keySet()) {
            if (!byName.containsKey(key)) throw new IllegalArgumentException("Unknown setting: " + key);
        }
        Map<String, String> out = new LinkedHashMap<>();
        for (SettingField field : fields) {
            String value = input.get(field.name());
            value = value == null || value.isBlank() ? field.defaultValue() : value.strip();
            if (value == null || value.isBlank()) {
                if (field.required()) throw new IllegalArgumentException("Setting " + field.name() + " is required");
                continue;
            }
            if (value.length() > MAX_VALUE) throw new IllegalArgumentException("Setting " + field.name() + " is too long");
            check(field, value);
            out.put(field.name(), value);
        }
        return out;
    }

    private static void check(SettingField field, String value) {
        boolean reference = value.contains("${");
        switch (field.type()) {
            case SECRET -> {
                if (!VARIABLE_REFERENCE.matcher(value).matches()) {
                    throw new IllegalArgumentException("Setting " + field.name()
                            + " must be a variable reference such as ${NAME}, never the secret itself");
                }
            }
            case NUMBER -> {
                if (!reference && !value.matches("-?\\d{1,12}(\\.\\d{1,6})?")) {
                    throw new IllegalArgumentException("Setting " + field.name() + " must be a number");
                }
            }
            case BOOLEAN -> {
                if (!value.equals("true") && !value.equals("false")) {
                    throw new IllegalArgumentException("Setting " + field.name() + " must be true or false");
                }
            }
            case SELECT -> {
                if (field.options().stream().map(InboundAccounts::optionValue).noneMatch(value::equals)) {
                    throw new IllegalArgumentException("Setting " + field.name() + " is not an allowed value");
                }
            }
            case WORKSPACE -> {
                if (!value.matches("\\d{1,12}")) {
                    throw new IllegalArgumentException("Setting " + field.name() + " must be a workspace");
                }
            }
            default -> { }
        }
    }

    /** The stored value of an option written {@code value|label}; a plain option is its own value. */
    static String optionValue(String option) {
        int bar = option.indexOf('|');
        return bar < 0 ? option : option.substring(0, bar);
    }
}
