package ai.octryx.capisco.workflow.service;

import java.time.LocalDateTime;
import java.util.Map;

/** Next run of a recurring timer: scheduleType "daily" at dailyTime, or recurring=true every delayAmount/delayUnit. */
final class RecurringTimerSchedule {

    private RecurringTimerSchedule() {
    }

    /** The next run, or null when the timer does not recur. */
    static LocalDateTime nextRun(Map<String, Object> config) {
        String scheduleType = String.valueOf(config.getOrDefault("scheduleType", "")).toLowerCase();
        boolean recurring = Boolean.TRUE.equals(config.get("recurring"))
                || "true".equalsIgnoreCase(String.valueOf(config.get("recurring")));

        if ("daily".equals(scheduleType)) {
            String[] parts = String.valueOf(config.getOrDefault("dailyTime", "14:00")).split(":");
            LocalDateTime candidate = LocalDateTime.now()
                    .withHour(Integer.parseInt(parts[0]))
                    .withMinute(parts.length > 1 ? Integer.parseInt(parts[1]) : 0)
                    .withSecond(0).withNano(0);
            return candidate.isBefore(LocalDateTime.now()) ? candidate.plusDays(1) : candidate;
        }
        if (!recurring) {
            return null;
        }
        int amount = config.get("delayAmount") instanceof Number n
                ? n.intValue()
                : Integer.parseInt(String.valueOf(config.getOrDefault("delayAmount", "0")));
        if (amount <= 0) {
            return null;
        }
        String unit = String.valueOf(config.getOrDefault("delayUnit", "minutes")).toLowerCase();
        return switch (unit) {
            case "seconds" -> LocalDateTime.now().plusSeconds(amount);
            case "hours" -> LocalDateTime.now().plusHours(amount);
            case "days" -> LocalDateTime.now().plusDays(amount);
            default -> LocalDateTime.now().plusMinutes(amount);
        };
    }
}
