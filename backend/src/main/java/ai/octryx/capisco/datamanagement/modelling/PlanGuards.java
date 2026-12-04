package ai.octryx.capisco.datamanagement.modelling;

import ai.octryx.capisco.appbuilder.service.ApprovalPolicyService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** The refusals checked before a plan runs, and the summary written after it ran. */
final class PlanGuards {

    private PlanGuards() {
    }

    /** Four eyes, where the data source's approval policy asks for them. */
    static void refuseUnapproved(ApprovalPolicyService approvals, PlanStore.StoredPlan plan,
                                 DataSource target) {
        if (!approvals.requiresApproval(
                ai.octryx.capisco.appbuilder.model.ApprovalPolicy.TargetType
                        .SCHEMA_APPLY, target.getId())) {
            return;
        }
        if (plan.rejected()) {
            throw new IllegalStateException("This plan was rejected by " + plan.rejectedBy()
                    + (plan.decisionNote() == null ? "" : ": " + plan.decisionNote())
                    + ". Work out a new plan rather than applying this one.");
        }
        if (!plan.approved()) {
            throw new IllegalStateException("Applying to " + target.getName() + " needs a second"
                    + " pair of eyes. This plan is waiting for somebody other than "
                    + plan.createdBy() + " to look at it and approve it.");
        }
    }

    /** Refuses before anything runs if any destructive step is unconfirmed. */
    static void refuseUnconfirmed(PlanStore.StoredPlan plan, Set<String> confirmations) {
        Set<String> typed = confirmations == null ? Set.of() : confirmations;
        List<String> missing = new ArrayList<>();
        for (ChangeStep step : plan.steps()) {
            if (step.destructive() && !typed.contains(step.confirmBy())) {
                missing.add(step.confirmBy() + " (" + step.description() + ")");
            }
        }
        if (!missing.isEmpty()) {
            throw new IllegalStateException("This plan destroys data and these have not been"
                    + " confirmed by name: " + String.join(", ", missing)
                    + ". Type each name to confirm it. Nothing has been applied.");
        }
    }

    /** A plan holding a refusal is not a plan. */
    static void refuseImpossible(PlanStore.StoredPlan plan) {
        for (ChangeStep step : plan.steps()) {
            if (ChangeStep.REFUSED.equals(step.action())) {
                throw new IllegalStateException("This plan contains something the modeller will"
                        + " not do: " + step.description() + ". Remove it from the model or do"
                        + " it as its own migration; the rest of the plan is not applied either,"
                        + " because half of a plan is not a state anybody designed.");
            }
        }
    }

    static String message(String outcome, List<Map<String, Object>> applied, String failure,
                           PlanStore.StoredPlan plan) {
        long done = applied.stream().filter(s -> "DONE".equals(s.get("outcome"))).count();
        long skipped = applied.stream().filter(s -> "SKIPPED".equals(s.get("outcome"))).count();
        if ("DONE".equals(outcome)) {
            return done + " of " + plan.steps().size() + " steps applied"
                    + (skipped > 0 ? ", " + skipped + " already done in an earlier run" : "")
                    + ". The schema now matches the model it was planned from.";
        }
        if (done == 0) {
            // Nothing ran, so the message must not read like a half-applied run.
            return "Nothing was applied: " + failure + " The database is untouched. Fix the"
                    + " cause and apply the same plan again.";
        }
        return "Stopped after " + done + " of " + plan.steps().size() + " steps: " + failure
                + " The steps that ran are recorded and stay applied - nothing was rolled back"
                + " beyond the failing step itself. Fix the cause and apply again with resume"
                + " to continue where this stopped.";
    }
}
