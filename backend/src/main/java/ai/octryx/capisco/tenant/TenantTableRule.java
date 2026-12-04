package ai.octryx.capisco.tenant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** What applies to ONE table of a data source in matters of the tenant. */
@Entity
@Table(name = "tenant_table_rules",
        uniqueConstraints = @UniqueConstraint(name = "uk_tenant_table_rule",
                columnNames = {"datasource_id", "table_name"}))
public class TenantTableRule {

    /** What passes as an identifier - everything else would be part of the statement. */
    public static final String IDENTIFIER = "[A-Za-z_][A-Za-z0-9_$]*";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Which data source the rule belongs to. */
    @Column(name = "datasource_id", nullable = false)
    private Long datasourceId;

    /**
     * The table the rule applies to - without schema, without quotes, case
     * does not matter.
     */
    @NotBlank
    @Size(max = 128)
    @Pattern(regexp = IDENTIFIER, message = "tableName must be a plain table name")
    @Column(name = "table_name", nullable = false, length = 128)
    private String tableName;

    @NotNull
    @Enumerated(EnumType.STRING)
    @Column(name = "binding_kind", nullable = false, length = 16)
    private TenantBindingKind bindingKind = TenantBindingKind.OWN_COLUMN;

    /**
     * The column of THIS table. For {@link TenantBindingKind#OWN_COLUMN} the tenant column itself;
     * empty means "the one of the data source".
     */
    @Size(max = 64)
    @Pattern(regexp = IDENTIFIER, message = "localColumn must be a plain column name")
    @Column(name = "local_column", length = 64)
    private String localColumn;

    /** The table that carries the tenant (only for PARENT_ROW). */
    @Size(max = 128)
    @Pattern(regexp = IDENTIFIER, message = "parentTable must be a plain table name")
    @Column(name = "parent_table", length = 128)
    private String parentTable;

    /** The column of the parent record that {@link #localColumn} points to. */
    @Size(max = 64)
    @Pattern(regexp = IDENTIFIER, message = "parentKeyColumn must be a plain column name")
    @Column(name = "parent_key_column", length = 64)
    private String parentKeyColumn;

    /** The tenant column OF THE PARENT RECORD; empty means "the one of the data source". */
    @Size(max = 64)
    @Pattern(regexp = IDENTIFIER, message = "parentTenantColumn must be a plain column name")
    @Column(name = "parent_tenant_column", length = 64)
    private String parentTenantColumn;

    /**
     * In which key kind the parent record carries the tenant; empty means
     * "like the data source" (see {@link TenantKeyKind}).
     */
    @Size(max = 32)
    @Column(name = "parent_key_kind", length = 32)
    private String parentKeyKind;

    /**
     * For {@code parentKeyKind = PROPERTY}: the key of the tenant property whose
     * value the parent record carries (see {@link TenantKeyKind}).
     */
    @Size(max = 64)
    @Pattern(regexp = "^$|^[a-z][a-z0-9_]{0,63}$", message = "parentKeyProperty must be a tenant property key")
    @Column(name = "parent_key_property", length = 64)
    private String parentKeyProperty;

    /** Additional condition on the parent record, as a plain comparison "column = value" - optional. */
    @Size(max = 64)
    @Pattern(regexp = IDENTIFIER, message = "parentFilterColumn must be a plain column name")
    @Column(name = "parent_filter_column", length = 64)
    private String parentFilterColumn;

    @Size(max = 255)
    @Column(name = "parent_filter_value", length = 255)
    private String parentFilterValue;

    /** Does an empty tenant column count as "applies to all" in THIS table? */
    @Column(name = "global_rows")
    private Boolean globalRows = Boolean.FALSE;

    /** What the rule is there for - for the next administrator. */
    @Size(max = 255)
    @Column(name = "note", length = 255)
    private String note;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getDatasourceId() {
        return datasourceId;
    }

    public void setDatasourceId(Long datasourceId) {
        this.datasourceId = datasourceId;
    }

    public String getTableName() {
        return tableName;
    }

    public void setTableName(String tableName) {
        this.tableName = tableName;
    }

    public TenantBindingKind getBindingKind() {
        return bindingKind;
    }

    public void setBindingKind(TenantBindingKind bindingKind) {
        this.bindingKind = bindingKind;
    }

    public String getLocalColumn() {
        return localColumn;
    }

    public void setLocalColumn(String localColumn) {
        this.localColumn = blankAsNull(localColumn);
    }

    public String getParentTable() {
        return parentTable;
    }

    public void setParentTable(String parentTable) {
        this.parentTable = blankAsNull(parentTable);
    }

    public String getParentKeyColumn() {
        return parentKeyColumn;
    }

    public void setParentKeyColumn(String parentKeyColumn) {
        this.parentKeyColumn = blankAsNull(parentKeyColumn);
    }

    public String getParentTenantColumn() {
        return parentTenantColumn;
    }

    public void setParentTenantColumn(String parentTenantColumn) {
        this.parentTenantColumn = blankAsNull(parentTenantColumn);
    }

    public String getParentKeyKind() {
        return parentKeyKind;
    }

    public void setParentKeyKind(String parentKeyKind) {
        this.parentKeyKind = blankAsNull(parentKeyKind);
    }

    public String getParentKeyProperty() {
        return parentKeyProperty;
    }

    public void setParentKeyProperty(String parentKeyProperty) {
        this.parentKeyProperty = blankAsNull(parentKeyProperty);
    }

    public String getParentFilterColumn() {
        return parentFilterColumn;
    }

    public void setParentFilterColumn(String parentFilterColumn) {
        this.parentFilterColumn = blankAsNull(parentFilterColumn);
    }

    public String getParentFilterValue() {
        return parentFilterValue;
    }

    public void setParentFilterValue(String parentFilterValue) {
        this.parentFilterValue = blankAsNull(parentFilterValue);
    }

    /** Never {@code null}: a rule without a setting lets no global rows through. */
    public boolean isGlobalRows() {
        return Boolean.TRUE.equals(globalRows);
    }

    public void setGlobalRows(Boolean globalRows) {
        this.globalRows = Boolean.TRUE.equals(globalRows);
    }

    public String getNote() {
        return note;
    }

    public void setNote(String note) {
        this.note = blankAsNull(note);
    }

    /** Empty inputs become {@code null}. */
    private static String blankAsNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
