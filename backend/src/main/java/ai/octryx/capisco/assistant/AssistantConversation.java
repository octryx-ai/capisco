package ai.octryx.capisco.assistant;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name="assistant_conversation", indexes=@Index(name="assistant_owner_expiry", columnList="owner,expiresAt"))
public class AssistantConversation {
    @Id public String id;
    @Column(nullable=false) public String owner;
    @Column(nullable=false, length=64) public String scope;
    @Column(nullable=false) public Instant createdAt;
    @Column(nullable=false) public Instant expiresAt;
    @Column(nullable=false, columnDefinition="TEXT") public String transcript = "[]";
    @Version public long revision;
}
