package ai.octryx.capisco.blob;

/**
 * The access rule of one kind of owner record, e.g. a conversation entry. Files have no rights of their own: whoever
 * may read the owner reads its files, whoever may write it attaches files.
 */
public interface BlobOwnerPolicy {

    /** The owner kind stored on files, e.g. {@code conversation-entry}. */
    String kind();

    /** Reading the owner as the signed-in user, through {@code pageId} when given. */
    boolean canRead(String ownerRef, Long pageId);

    boolean canWrite(String ownerRef, Long pageId);

    /** The tenant of the owner record, stored on its files. */
    Long tenantOf(String ownerRef);
}
