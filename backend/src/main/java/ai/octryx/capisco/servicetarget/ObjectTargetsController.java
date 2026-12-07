package ai.octryx.capisco.servicetarget;

import ai.octryx.capisco.ontology.runtime.ObjectFields;
import ai.octryx.capisco.ontology.runtime.ObjectNotFoundException;
import com.fasterxml.jackson.annotation.JsonInclude;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

/** The service target clocks of an object the caller may see, and their history. */
@RestController
@RequestMapping("/api/ontology/runtime/objects/{type}/{id}/targets")
@PreAuthorize("isAuthenticated()")
public class ObjectTargetsController {

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ClockView(String target, String label, String policy, int policyVersion, ClockState state,
                            boolean breached, boolean warned, Instant startedAt, Instant dueAt, Instant metAt,
                            Instant breachedAt, long minutes, long remainingMinutes, String calendar, String pausedReason) { }

    public record EventView(String target, String kind, Instant at, String actor, String detail) { }

    public record TargetsView(List<ClockView> clocks, List<EventView> history) { }

    private final ObjectFields fields;
    private final ServiceClocks clocks;

    public ObjectTargetsController(ObjectFields fields, ServiceClocks clocks) {
        this.fields = fields;
        this.clocks = clocks;
    }

    @GetMapping
    public TargetsView view(@RequestParam(required = false) String workspace, @PathVariable String type, @PathVariable String id) {
        ObjectFields.Subject s;
        try {
            s = fields.subject(workspace, type, id);
        } catch (ObjectNotFoundException missing) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        List<ClockView> views = clocks.clocks(s.workspaceId(), s.typeKeys(), s.id()).stream().map(c -> new ClockView(
                c.getTargetKey(), c.getLabel(), c.getPolicyName(), c.getPolicyVersion(), c.getState(), c.isBreached(),
                c.isWarned(), c.getStartedAt(), c.getDueAt(), c.getMetAt(), c.getBreachedAt(), c.getMinutes(),
                clocks.remaining(c), c.getCalendar(), c.getPausedReason())).toList();
        List<EventView> history = clocks.history(s.workspaceId(), s.typeKeys(), s.id()).stream().map(e ->
                new EventView(e.getTargetKey(), e.getKind().name(), e.getAt(), e.getActor(), e.getDetail())).toList();
        return new TargetsView(views, history);
    }
}
