package ai.octryx.capisco.servicetarget;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

/**
 * One version of a service target policy: the business calendar its targets count in (none = every minute) and the
 * targets, each with its working minutes, the share after which it warns and what reopening does to it.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record PolicyDefinition(String calendar, List<Target> targets) {

    public PolicyDefinition {
        targets = targets == null ? List.of() : List.copyOf(targets);
        if (calendar != null && calendar.isBlank()) calendar = null;
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Target(String key, String label, long minutes, Integer warnPercent, ReopenRule onReopen) {
        public Target {
            if (warnPercent == null) warnPercent = 80;
            if (onReopen == null) onReopen = ReopenRule.KEEP;
        }
    }
}
