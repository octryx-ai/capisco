package ai.octryx.capisco.moduleapi;

/** Raised when a module asks for a need no operator has bound yet; carries the key so the message says what to do. */
public class ModuleDataSourceNotBoundException extends RuntimeException {

    private final String needKey;

    public ModuleDataSourceNotBoundException(String needKey, String message) {
        super(message);
        this.needKey = needKey;
    }

    /** The unbound key - the one thing an operator has to look up. */
    public String getNeedKey() { return needKey; }
}
