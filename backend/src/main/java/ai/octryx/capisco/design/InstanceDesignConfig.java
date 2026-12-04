package ai.octryx.capisco.design;

import jakarta.persistence.*;

/** Schema creation/update follows the existing Hibernate ddl-auto lifecycle. */
@Entity
@Table(name="instance_design")
public class InstanceDesignConfig {
    @Id private Integer id;
    @Column(nullable=false,columnDefinition="TEXT") private String tokens="{}";
    @Column(nullable=false) private long revision=0;
    protected InstanceDesignConfig() {}
}
