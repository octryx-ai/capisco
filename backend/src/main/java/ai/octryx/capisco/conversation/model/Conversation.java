package ai.octryx.capisco.conversation.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/**
 * A thread of messages, notes and events about one record. It belongs to a tenant and an owning workspace; the record
 * link names an ontology object ({@code OBJECT}, type key and id) or a dataset row ({@code ROW}, dataset and key).
 */
@Entity
@Table(name = "conversation",
        uniqueConstraints = @UniqueConstraint(name = "uk_conversation_ref", columnNames = "public_ref"),
        indexes = @Index(name = "idx_conversation_record", columnList = "record_kind,record_type,record_key"))
@Getter
@Setter
public class Conversation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "public_ref", nullable = false, length = 40, updatable = false)
    private String publicRef;

    @Column(name = "tenant_id")
    private Long tenantId;

    @Column(name = "workspace_id")
    private Long workspaceId;

    @Column(name = "subject", length = 500)
    private String subject;

    @Column(name = "record_kind", length = 20)
    private String recordKind;

    @Column(name = "record_type", length = 200)
    private String recordType;

    @Column(name = "record_key", length = 400)
    private String recordKey;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private ConversationStatus status = ConversationStatus.OPEN;

    @Column(name = "merged_into_id")
    private Long mergedIntoId;

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at")
    private Instant updatedAt;

    @Version
    @Column(name = "row_version")
    private long rowVersion;
}
