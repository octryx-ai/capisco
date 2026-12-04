package ai.octryx.capisco.tenant;

/** The answer to the question "how does THIS table reach its tenant?". */
public record TenantBinding(TenantBindingKind bindingKind, String column, TenantTableRule rule,
                               boolean globalRows) {

    public static TenantBinding ownColumn(String column) {
        return new TenantBinding(TenantBindingKind.OWN_COLUMN, column, null, false);
    }

    /** From a configured rule - it also says whether global rows apply. */
    public static TenantBinding ownColumn(String column, TenantTableRule rule) {
        return new TenantBinding(TenantBindingKind.OWN_COLUMN, column, rule,
                rule != null && rule.isGlobalRows());
    }

    public static TenantBinding unresolved() {
        return new TenantBinding(TenantBindingKind.UNRESOLVED, null, null, false);
    }

    public static TenantBinding withoutTenant(TenantTableRule rule) {
        return new TenantBinding(TenantBindingKind.NO_TENANT, null, rule, false);
    }

    public static TenantBinding parentRow(TenantTableRule rule) {
        return new TenantBinding(TenantBindingKind.PARENT_ROW, null, rule,
                rule != null && rule.isGlobalRows());
    }
}
