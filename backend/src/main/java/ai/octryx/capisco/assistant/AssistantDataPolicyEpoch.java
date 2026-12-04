package ai.octryx.capisco.assistant;

import jakarta.persistence.*;
/** Application RUNTIME metadata only; never exported as business configuration. */
@Entity @Table(name="assistant_data_policy_epoch")
public class AssistantDataPolicyEpoch {
    @Id Long id=1L;
    @Version long version;
    @Column(columnDefinition="text",nullable=false) String fingerprint;
    @Column(nullable=false) String token;
}
