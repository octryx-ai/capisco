package ai.octryx.capisco.moduleapi.admin;

/**
 * Who uses a section: the signed-in user, whether an administrator, and the origin of the screen (scheme, host
 * and base path), so a module can build a return address for an external authorisation.
 */
public record AdminCaller(String username, boolean admin, String origin) {
}
