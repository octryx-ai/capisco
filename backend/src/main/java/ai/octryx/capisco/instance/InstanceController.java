package ai.octryx.capisco.instance;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** What this instance is, and what the jobs are doing: which process runs a job and whether it is alive. */
@RestController
@RequestMapping("/api/instance")
@PreAuthorize("hasRole('ADMIN')")
public class InstanceController {

    private final InstanceRole instance;
    private final JobClaim claims;

    public InstanceController(InstanceRole instance, JobClaim claims) {
        this.instance = instance;
        this.claims = claims;
    }

    @GetMapping
    public Map<String, Object> instance() {
        Map<String, Object> body = new LinkedHashMap<>(instance.asMap());
        body.put("message", switch (instance.role()) {
            case InstanceRole.WEB -> "This process serves the screens and runs no scheduled"
                    + " work. Something else has to be a WORKER or a BOTH, or nothing scheduled"
                    + " happens at all.";
            case InstanceRole.WORKER -> "This process runs the scheduled work and is not where"
                    + " anybody browses.";
            default -> "This process does both - the screens and the scheduled work share it."
                    + " Splitting them is worth doing when the background work starts being"
                    + " felt by whoever is clicking.";
        });
        return body;
    }

    /** The jobs somebody currently owns, and whether their owner is still alive. */
    @GetMapping("/jobs")
    public Map<String, Object> jobs() {
        List<Map<String, Object>> flying = claims.inFlight();
        long expired = flying.stream()
                .filter(j -> Boolean.TRUE.equals(j.get("leaseExpired"))).count();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("jobs", flying);
        body.put("count", flying.size());
        body.put("message", flying.isEmpty()
                ? "No job is claimed right now."
                : flying.size() + " job(s) claimed"
                        + (expired == 0 ? ", all with a live lease."
                                : ", " + expired + " with a lease that has run out - whoever"
                                        + " claimed those is not renewing, so another instance"
                                        + " may take them over."));
        return body;
    }
}
