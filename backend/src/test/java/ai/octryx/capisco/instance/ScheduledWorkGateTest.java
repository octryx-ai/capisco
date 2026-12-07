package ai.octryx.capisco.instance;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Every scheduled method asks whether this instance runs jobs; one that does not silently undoes the web/worker split.
 * Reads the platform's own sources, tolerating annotations and comments between {@code @Scheduled} and the method.
 */
class ScheduledWorkGateTest {

    /** Where a scheduled method is allowed to run everywhere, and why. */
    private record AlwaysOn(String file, String why) {
    }

    /**
     * The exceptions, each with its reason written down.
     *
     * <p>An empty list would be tidier and would be a lie: some scheduled work
     * genuinely belongs to every process, and an exception with a reason beside
     * it is honest where a silently unguarded method is not.
     */
    private static final List<AlwaysOn> ALWAYS_ON = List.of(
            new AlwaysOn("RuntimeDelivery.java",
                    "The heartbeat keeps THIS process's own SSE connections honest. Connections"
                            + " belong to the instance holding them, so it has to run wherever"
                            + " they are."),
            new AlwaysOn("TenantScopeSnapshot.java",
                    "A per-process cache. Refreshing it on one instance would leave the others"
                            + " serving from a stale one."),
            new AlwaysOn("WorkflowJobQueueService.java",
                    "Deliberately runs on every pod. Each one looks for due jobs and claims them"
                            + " individually, so the work SPREADS across the cluster instead of"
                            + " landing on whichever pod holds a lease. The claim is what makes"
                            + " that safe - see JobClaim."),
            new AlwaysOn("OutboxWorker.java",
                    "Runs on every job pod like the job queue: each message is claimed with one conditional"
                            + " update under a lease, so sending spreads across pods and never happens twice."),
            new AlwaysOn("InboundRuntime.java",
                    "Runs on every job pod: each inbound account is read only by the pod holding its lease,"
                            + " so accounts spread across pods and a dead pod's accounts move on when its lease ends.")
    );

    private static final Pattern SCHEDULED = Pattern.compile(
            "@Scheduled\\([^)]*\\)[^\\n]*\\n(?:\\s*(?:@\\w+(?:\\([^)]*\\))?|//[^\\n]*)\\n)*"
                    + "\\s*(?:public|protected|private)\\s+void\\s+(\\w+)\\s*\\([^)]*\\)\\s*\\{"
                    + "([^}]{0,400})");

    @Test
    @DisplayName("Every scheduled method runs once across the cluster, not once per pod")
    void everySchedulerAsks() throws IOException {
        List<String> unguarded = new ArrayList<>();
        int found = 0;

        for (Path file : sources()) {
            String text = Files.readString(file);
            if (!text.contains("@Scheduled")) {
                continue;
            }
            String name = file.getFileName().toString();
            boolean excused = ALWAYS_ON.stream().anyMatch(a -> a.file().equals(name));

            Matcher matcher = SCHEDULED.matcher(text);
            while (matcher.find()) {
                found++;
                if (excused) {
                    continue;
                }
                String body = matcher.group(2);
                /*
                 * The lease, not merely the role. Two pods of one Deployment
                 * carry the same configuration, so both are BOTH and a role
                 * check alone lets every timer fire on both - which is the
                 * failure this whole thing exists to prevent, and the one that
                 * looks like everything working.
                 */
                boolean once = body.contains("once(\"") || body.contains("runExclusively(");
                if (!once) {
                    unguarded.add(name + "." + matcher.group(1) + "()");
                }
            }
        }

        // A walk that finds nothing passes every check, so a moved source root must fail loudly.
        // The floor dropped when four timers became one housekeeping rule.
        assertTrue(found >= 5, "only " + found + " scheduled methods found - the scan is"
                + " probably broken, which would make this test pass for the wrong reason");

        assertEquals(List.of(), unguarded,
                "these fire on every pod of a cluster, so the work happens once per pod instead"
                        + " of once per interval - and nothing looks wrong while it does:\n  "
                        + String.join("\n  ", unguarded));
    }

    @Test
    @DisplayName("A WEB instance runs no jobs; BOTH and WORKER do")
    void theRoleDecides() {
        assertTrue(role(InstanceRole.BOTH).runsJobs());
        assertTrue(role(InstanceRole.WORKER).runsJobs());
        assertTrue(!role(InstanceRole.WEB).runsJobs());

        // And the other way round, because a WORKER is not somewhere to browse.
        assertTrue(role(InstanceRole.WEB).servesUi());
        assertTrue(role(InstanceRole.BOTH).servesUi());
        assertTrue(!role(InstanceRole.WORKER).servesUi());
    }

    @Test
    @DisplayName("An unreadable role refuses to start rather than guessing")
    void aTypoIsRefused() {
        /*
         * The dangerous default would be "anything I do not recognise means no
         * jobs" - a queue that stops moving, with nothing to see. Refusing at
         * startup is loud, and loud is what a typo needs.
         */
        IllegalStateException e = org.junit.jupiter.api.Assertions.assertThrows(
                IllegalStateException.class, () -> role("WOKER").announce());
        assertTrue(e.getMessage().contains("BOTH, WEB or WORKER"), e.getMessage());
    }

    private static InstanceRole role(String value) {
        InstanceRole role = new InstanceRole();
        set(role, "configured", value);
        set(role, "configuredName", "test");
        if (!"WOKER".equals(value)) {
            role.announce();
        }
        return role;
    }

    private static void set(Object target, String field, String value) {
        try {
            var f = InstanceRole.class.getDeclaredField(field);
            f.setAccessible(true);
            f.set(target, value);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }

    /** The platform's own sources, including the modules. */
    private static List<Path> sources() throws IOException {
        List<Path> out = new ArrayList<>();
        for (String root : new String[] { "src/main/java", "../modules" }) {
            Path base = Paths.get(root);
            if (!Files.isDirectory(base)) {
                continue;
            }
            try (Stream<Path> walk = Files.walk(base)) {
                walk.filter(p -> p.toString().endsWith(".java")).forEach(out::add);
            }
        }
        return out;
    }
}
