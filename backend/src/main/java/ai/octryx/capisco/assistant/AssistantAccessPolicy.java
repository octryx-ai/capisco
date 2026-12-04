package ai.octryx.capisco.assistant;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="assistant_access_policy")
public class AssistantAccessPolicy {
    @Id Long id=1L;
    @Version long version;
    long revision;
    @Column(columnDefinition="text",nullable=false) String rules="[]";
    @org.hibernate.annotations.ColumnDefault("'{}'")
    @Column(columnDefinition="text",nullable=false) String subjectRevisions="{}";
    String userDefault="default";
    String adminDefault="fast";
    String updatedBy;
    Instant updatedAt;
}
