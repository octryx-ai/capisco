package ai.octryx.capisco.moduleapi.connector;

/**
 * How a target authenticates: {@code *_FILE} modes use secret files from the deployment, BEARER/BASIC/HEADER a registered service connection.
 * The connector never sees the secret either way.
 */
public enum AuthMode { NONE, BEARER_FILE, BASIC_FILES, HEADER_FILE, BEARER, BASIC, HEADER }
