package ai.octryx.capisco.application.model;

import jakarta.persistence.*;
import java.util.HashSet;
import java.util.Set;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * An application bundles pages into a usable unit with its own menu, a tile on
 * the start page and role visibility.
 *
 * <p>Three types, and there are no others: BUILDER = pages built in the App
 * Builder; MODULE = an application that a module JAR registers for itself at
 * startup (see ModuleRegistry); EXTERNAL = an embedded foreign application (a
 * Java application of one's own, for instance), opened through externalUrl.
 */
@Entity
@Table(name = "applications")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Application {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    /**
     * English address name, the first segment of {@code /<slug>/<page>} (see service.AddressSlug); empty means derived
     * from {@link #name}. Kept apart from the name so renaming or translating an application does not move its pages.
     */
    @Column(name = "slug", length = 80)
    private String slug;

    // Set when the application comes from a module JAR (the upsert key of the
    // self-registration at startup); null = manually created application.
    @Column(name = "module_id")
    private String moduleId;

    @Column(columnDefinition = "TEXT")
    private String description;

    // Icon for the start page tile (FontAwesome class, as in mapping lists)
    private String icon;

    // Accent colour of the tile
    private String color;

    @Column(nullable = false)
    @Builder.Default
    private String type = "BUILDER"; // BUILDER | MODULE | EXTERNAL

    @Column(name = "external_url", length = 1024)
    private String externalUrl;

    // Landing page when the application is opened, e.g. /appbuilder/44/view
    @Column(name = "start_path", length = 512)
    private String startPath;

    @Column(name = "sort_order")
    @Builder.Default
    private Integer sortOrder = 0;

    /** Stages this object exists on (stage.StageService), comma separated; empty = everywhere. */
    @Column(name = "stages", length = 100)
    private String stages;

    @Builder.Default
    private Boolean active = true;

    /**
     * Whether the module behind this application is in operation; off closes tile, menu, bundle and REST paths.
     * Written once by the registration, so switching a module off survives restarts (see {@code ModuleSwitch}).
     */
    @Column(name = "module_enabled")
    @Builder.Default
    private Boolean moduleEnabled = true;

    // Empty = visible to all users (same semantics as MenuItem.roles). An ADMIN
    // is visible-to regardless - see ApplicationAccessService.isVisible.
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "application_roles", joinColumns = @JoinColumn(name = "application_id"))
    @Column(name = "role")
    @Builder.Default
    private Set<String> roles = new HashSet<>();

    /**
     * Whether the module's role default was already written into {@code roles}, remembered because an empty set is a valid answer.
     * Stays {@code false} for applications built here.
     */
    @Column(name = "module_roles_applied")
    @Builder.Default
    private Boolean moduleRolesApplied = false;
}
