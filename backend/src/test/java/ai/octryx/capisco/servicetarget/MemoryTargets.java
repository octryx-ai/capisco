package ai.octryx.capisco.servicetarget;

import ai.octryx.capisco.ontology.Stub;

import java.lang.reflect.Field;
import java.time.Instant;
import java.util.*;

/** Policies, versions, clocks and clock events kept in lists, behind their repository interfaces. */
final class MemoryTargets {

    final List<ServiceTargetPolicy> policyRows = new ArrayList<>();
    final List<ServiceTargetPolicyVersion> versionRows = new ArrayList<>();
    final List<ServiceClock> clockRows = new ArrayList<>();
    final List<ServiceClockEvent> eventRows = new ArrayList<>();
    private long next = 1;

    ServiceTargetPolicyRepository policies() {
        return Stub.of(ServiceTargetPolicyRepository.class)
                .on("save", a -> add(policyRows, a[0]))
                .on("findByWorkspaceIdAndName", a -> policyRows.stream().filter(p -> p.getWorkspaceId().equals(a[0])
                        && p.getName().equals(a[1])).findFirst())
                .on("findByWorkspaceIdOrderByName", a -> policyRows.stream().filter(p -> p.getWorkspaceId().equals(a[0])).toList())
                .get();
    }

    ServiceTargetPolicyVersionRepository versions() {
        return Stub.of(ServiceTargetPolicyVersionRepository.class).on("save", a -> add(versionRows, a[0]))
                .on("findByPolicyIdOrderByVersionDesc", a -> versionRows.stream().filter(v -> v.getPolicyId().equals(a[0]))
                        .sorted(Comparator.comparingInt(ServiceTargetPolicyVersion::getVersion).reversed()).toList()).get();
    }

    ServiceClockRepository clocks() {
        return Stub.of(ServiceClockRepository.class)
                .on("save", a -> add(clockRows, a[0])).on("saveAndFlush", a -> add(clockRows, a[0]))
                .on("findById", a -> clockRows.stream().filter(c -> c.getId().equals(a[0])).findFirst())
                .on("findByWorkspaceIdAndSubjectTypeInAndSubjectIdOrderById", a -> clockRows.stream().filter(c ->
                        c.getWorkspaceId().equals(a[0]) && ((Collection<?>) a[1]).contains(c.getSubjectType())
                                && c.getSubjectId().equals(a[2])).toList())
                .on("findTop200ByStateAndBreachedFalseAndDueAtLessThanEqualOrderByDueAt", a -> clockRows.stream().filter(c ->
                        c.getState() == a[0] && !c.isBreached() && c.getDueAt() != null && !c.getDueAt().isAfter((Instant) a[1])).toList())
                .on("findTop200ByStateAndWarnedFalseAndWarnAtLessThanEqualOrderByWarnAt", a -> clockRows.stream().filter(c ->
                        c.getState() == a[0] && !c.isWarned() && c.getWarnAt() != null && !c.getWarnAt().isAfter((Instant) a[1])).toList())
                .get();
    }

    ServiceClockEventRepository events() {
        return Stub.of(ServiceClockEventRepository.class).on("save", a -> add(eventRows, a[0])).get();
    }

    private <T> T add(List<T> rows, Object row) {
        @SuppressWarnings("unchecked") T t = (T) row;
        try {
            Field id = t.getClass().getDeclaredField("id");
            id.setAccessible(true);
            if (id.get(t) == null) {
                id.set(t, next++);
                rows.add(t);
            }
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
        return t;
    }
}
