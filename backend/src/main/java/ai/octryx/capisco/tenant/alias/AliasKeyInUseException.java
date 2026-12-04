package ai.octryx.capisco.tenant.alias;

/** Another tenant is already addressed by this name. Not an ordinary input error. */
public class AliasKeyInUseException extends RuntimeException {

    private final String aliasKey;
    private final String otherTenant;

    public AliasKeyInUseException(String aliasKey, String otherTenant) {
        super(aliasKey + " -> " + otherTenant);
        this.aliasKey = aliasKey;
        this.otherTenant = otherTenant;
    }

    public String getAliasKey() {
        return aliasKey;
    }

    public String getOtherTenant() {
        return otherTenant;
    }
}
