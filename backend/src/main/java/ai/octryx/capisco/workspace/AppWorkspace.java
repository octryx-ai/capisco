package ai.octryx.capisco.workspace;

import jakarta.persistence.*;
import java.util.ArrayList;
import java.util.List;

/** A purpose-built group of applications; a user sees it when they may open at least one of them. */
@Entity
@Table(name = "workspaces")
public class AppWorkspace {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    /** Stable, URL-safe name ("ops"). Not "key": reserved word in several databases. */
    @Column(name = "workspace_key", nullable = false, unique = true, length = 40) private String key;
    @Column(nullable = false, length = 80) private String name;
    @Column(columnDefinition = "TEXT") private String description;
    /** Lucide icon name, rendered by the shared icon component. */
    @Column(nullable = false, length = 40) private String icon = "LayoutGrid";
    /** One of {@link AppWorkspaceRules#COLORS}: white icons stay readable on each. */
    @Column(nullable = false, length = 7) private String color = AppWorkspaceRules.COLORS.get(0);
    @Column(name = "sort_order", nullable = false) private int sortOrder = 50;
    /** The administration workspace: seeded, ADMIN only, cannot be deleted or renamed. */
    @Column(name = "built_in", nullable = false) private boolean builtIn = false;
    /** Where opening the workspace leads (a page or route such as /appbuilder/12/view); null = the start page. */
    @Column(name = "start_path", length = 255) private String startPath;
    /** The workspace's look in the shell as JSON (see WorkspaceTheme); null = the instance design. */
    @Column(columnDefinition = "TEXT") private String theme;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "workspace_applications", joinColumns = @JoinColumn(name = "workspace_id"))
    @OrderColumn(name = "position")
    @Column(name = "application_id", nullable = false)
    private List<Long> applicationIds = new ArrayList<>();

    /** Users who build in this workspace; their application roles stay as they are. */
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "workspace_builders", joinColumns = @JoinColumn(name = "workspace_id"))
    @Column(name = "username", nullable = false, length = 255)
    private java.util.Set<String> builders = new java.util.TreeSet<>();

    /** Users who manage members, settings, export and import of this workspace, and build in it. */
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "workspace_owners", joinColumns = @JoinColumn(name = "workspace_id"))
    @Column(name = "username", nullable = false, length = 255)
    private java.util.Set<String> owners = new java.util.TreeSet<>();

    public java.util.Set<String> getBuilders() { return builders; }
    public void setBuilders(java.util.Collection<String> builders) { this.builders = new java.util.TreeSet<>(builders); }
    public java.util.Set<String> getOwners() { return owners; }
    public void setOwners(java.util.Collection<String> owners) { this.owners = new java.util.TreeSet<>(owners); }

    public Long getId() { return id; }
    public String getKey() { return key; }
    public void setKey(String key) { this.key = key; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getIcon() { return icon; }
    public void setIcon(String icon) { this.icon = icon; }
    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }
    public int getSortOrder() { return sortOrder; }
    public void setSortOrder(int sortOrder) { this.sortOrder = sortOrder; }
    public boolean isBuiltIn() { return builtIn; }
    public void setBuiltIn(boolean builtIn) { this.builtIn = builtIn; }
    public String getStartPath() { return startPath; }
    public void setStartPath(String startPath) { this.startPath = startPath; }
    public String getTheme() { return theme; }
    public void setTheme(String theme) { this.theme = theme; }
    public List<Long> getApplicationIds() { return applicationIds; }
    public void setApplicationIds(List<Long> applicationIds) { this.applicationIds = new ArrayList<>(applicationIds); }
}
