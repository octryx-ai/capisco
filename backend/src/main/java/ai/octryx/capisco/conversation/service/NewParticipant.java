package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.model.ParticipantRole;

/** A participant to add; addresses are compared case-insensitively. */
public record NewParticipant(String address, String displayName, ParticipantRole role, boolean external) {
}
