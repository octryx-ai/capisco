package ai.octryx.capisco.moduleapi.messaging;

/** A stored file a module may send: name, media type and bytes, read under the host's access and scan rules. */
public record FileContent(String id, String filename, String mediaType, byte[] content) {
}
