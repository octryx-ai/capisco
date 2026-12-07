package ai.octryx.capisco.messaging.sections;

import ai.octryx.capisco.messaging.LazyContributions;
import ai.octryx.capisco.messaging.ModuleContributions;
import ai.octryx.capisco.moduleapi.admin.AdminSection;
import ai.octryx.capisco.moduleapi.admin.AdminSectionProvider;
import ai.octryx.capisco.moduleapi.messaging.MessagingHost;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Supplier;

/** The settings screens modules contribute through {@link AdminSectionProvider}, loaded once on first use. */
@Component
public class ModuleAdminSections {

    private final LazyContributions<AdminSection> sections;

    @Autowired
    public ModuleAdminSections(ObjectProvider<MessagingHost> host) {
        this(host::getObject, ModuleAdminSections.class.getClassLoader());
    }

    ModuleAdminSections(Supplier<MessagingHost> host, ClassLoader loader) {
        this.sections = new LazyContributions<>(() -> ModuleContributions.load(AdminSectionProvider.class, loader,
                p -> p.sections(host.get()), AdminSection::id, Map.of()));
    }

    private ModuleAdminSections(Map<String, AdminSection> fixed) {
        this.sections = new LazyContributions<>(() -> fixed);
    }

    /** Fixed sections, no discovery (tests). */
    public static ModuleAdminSections of(List<AdminSection> fixed) {
        Map<String, AdminSection> byId = new LinkedHashMap<>();
        fixed.forEach(s -> ModuleContributions.add(byId, s, AdminSection::id, "fixed"));
        return new ModuleAdminSections(byId);
    }

    public Map<String, AdminSection> all() {
        return sections.get();
    }

    public Optional<AdminSection> find(String id) {
        return Optional.ofNullable(id == null ? null : all().get(id));
    }
}
