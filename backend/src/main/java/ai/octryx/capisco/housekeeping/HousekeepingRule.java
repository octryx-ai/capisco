package ai.octryx.capisco.housekeeping;

/**
 * One thing that grows, and the rule for how much of it is kept; the runner owns schedule and cluster safety.
 * Every rule must answer {@link #wouldRemove} without changing anything, so previews and dry runs work.
 */
public interface HousekeepingRule {

    /**
     * SYSTEM rules are compiled in and their settings belong to this installation only.
     * DATASET rules are authored about a customer's own database and travel with staging.
     */
    enum Scope {
        SYSTEM,
        DATASET
    }

    default Scope scope() {
        return Scope.SYSTEM;
    }

    /** What the setting counts. */
    enum Unit {
        /** Keep everything newer than N days. */
        DAYS,
        /** Keep the newest N per owning thing (per page, per workflow, …). */
        VERSIONS
    }

    /** Stable identifier, used as the settings key. Never renamed. */
    String id();

    /** What grows, in the words somebody would use for it. */
    String title();

    /** What the rule keeps and what it throws away, said plainly next to the number on the screen. */
    String explains();

    Unit unit();

    /** What this rule keeps when nobody has said otherwise. */
    int defaultKeep();

    /**
     * The smallest value that is not destructive, refused below this.
     *
     * <p>Zero days would mean "delete everything including what happened a
     * minute ago", which is never what somebody means and always what they get
     * when a field is left empty.
     */
    default int minimumKeep() {
        return 1;
    }

    /** How many rows this setting would remove right now. Changes nothing. */
    long wouldRemove(int keep);

    /**
     * Remove them, and report how many went.
     *
     * <p>The runner has already decided that this rule is enabled, that this
     * pod is the one doing it, and that the value is within bounds.
     */
    long remove(int keep);

    /** Whether this rule is on when nothing has been said; authored rules carry their own switch. */
    default boolean enabledByDefault() {
        return true;
    }

    /** Whether this rule only reports, when nothing has been said about it. */
    default boolean dryRunByDefault() {
        return false;
    }

    /**
     * Whether the rule can run at all here.
     *
     * <p>A module's table does not exist in an installation without that
     * module, and a rule for it must say so rather than fail every night.
     */
    default boolean available() {
        return true;
    }
}
