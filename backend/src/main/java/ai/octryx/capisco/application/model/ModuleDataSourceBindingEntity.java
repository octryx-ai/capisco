package ai.octryx.capisco.application.model;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * The operator's answer to one module data source need: this key reads that registered data source.
 * Keyed by the module's key, not its id; no address or credentials live here.
 */
@Entity
@Table(name = "module_datasource_bindings",
       uniqueConstraints = @UniqueConstraint(name = "uk_module_ds_need_key", columnNames = "need_key"))
public class ModuleDataSourceBindingEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** The module that declared the need - recorded for the administration screen. */
    @Column(name = "module_id", nullable = false, length = 100)
    private String moduleId;

    /** The module's stable logical key, e.g. "sales-reporting". */
    @Column(name = "need_key", nullable = false, length = 150)
    private String needKey;

    @Column(name = "datasource_id", nullable = false)
    private Long dataSourceId;

    @Column(name = "updated_on")
    private LocalDateTime updatedOn;

    @Column(name = "updated_by", length = 100)
    private String updatedBy;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getModuleId() { return moduleId; }
    public void setModuleId(String moduleId) { this.moduleId = moduleId; }

    public String getNeedKey() { return needKey; }
    public void setNeedKey(String needKey) { this.needKey = needKey; }

    public Long getDataSourceId() { return dataSourceId; }
    public void setDataSourceId(Long dataSourceId) { this.dataSourceId = dataSourceId; }

    public LocalDateTime getUpdatedOn() { return updatedOn; }
    public void setUpdatedOn(LocalDateTime updatedOn) { this.updatedOn = updatedOn; }

    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }
}
