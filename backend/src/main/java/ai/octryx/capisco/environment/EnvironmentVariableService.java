package ai.octryx.capisco.environment;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Substitutes ${NAME} in settings on use, never on load or save, so the stored reference stays.
 * Values are cached in memory; every write clears the cache.
 */
@Service
public class EnvironmentVariableService {

    private static final Logger logger = LoggerFactory.getLogger(EnvironmentVariableService.class);

    /** ${NAME} - letters, digits, underscore, dot and hyphen. */
    private static final Pattern REFERENCE = Pattern.compile("\\$\\{([A-Za-z0-9_.\\-]+)}");

    private final EnvironmentVariableRepository repository;
    private final Map<String, String> cache = new ConcurrentHashMap<>();
    private volatile boolean loadedOnce = false;

    public EnvironmentVariableService(EnvironmentVariableRepository repository) {
        this.repository = repository;
    }

    /**
     * Text with the values substituted. A variable without a value stays as
     * ${NAME} - deliberately: a half-resolved address fails visibly, whereas a
     * silently empty piece would give a connection into nowhere.
     */
    public String resolve(String text) {
        if (text == null || !text.contains("${")) return text;
        load();
        Matcher m = REFERENCE.matcher(text);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            String value = cache.get(m.group(1));
            m.appendReplacement(sb, Matcher.quoteReplacement(
                    value == null || value.isBlank() ? m.group(0) : value));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    /** Which variables a text needs. */
    public Set<String> references(String... texts) {
        Set<String> names = new LinkedHashSet<>();
        for (String t : texts) {
            if (t == null) continue;
            Matcher m = REFERENCE.matcher(t);
            while (m.find()) names.add(m.group(1));
        }
        return names;
    }

    /** Which of them have no value here yet - the list for the form. */
    public Set<String> missing(String... texts) {
        load();
        Set<String> pending = new LinkedHashSet<>();
        for (String name : references(texts)) {
            String value = cache.get(name);
            if (value == null || value.isBlank()) pending.add(name);
        }
        return pending;
    }

    /** Creates a variable without a value when it does not exist yet. */
    @Transactional
    public boolean register(String name, String description, boolean secret) {
        if (name == null || name.isBlank()) return false;
        if (repository.findByName(name).isPresent()) return false;
        EnvironmentVariable v = new EnvironmentVariable();
        v.setName(name);
        v.setDescription(description);
        v.setSecret(secret);
        repository.save(v);
        discard();
        logger.info("Variable '{}' declared - the value is still missing", name);
        return true;
    }

    public void discard() {
        loadedOnce = false;
        cache.clear();
    }

    private void load() {
        if (loadedOnce) return;
        synchronized (this) {
            if (loadedOnce) return;
            try {
                for (EnvironmentVariable v : repository.findAll()) {
                    if (v.getValue() != null) cache.put(v.getName(), v.getValue());
                }
                loadedOnce = true;
            } catch (Exception e) {
                logger.warn("Variables not loaded: {}", e.getMessage());
            }
        }
    }
}
