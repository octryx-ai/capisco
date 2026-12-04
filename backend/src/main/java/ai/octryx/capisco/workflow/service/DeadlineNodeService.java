package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.workflow.model.BusinessCalendar;
import ai.octryx.capisco.workflow.repository.BusinessCalendarRepository;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Working-day deadlines: DEADLINE (N working days on), BETWEEN (working days between two times) and IS_OVERDUE.
 * Results carry "deadlineIso" so a wait step can use it directly.
 */
@Service
public class DeadlineNodeService {

    private final BusinessCalendarRepository calendars;

    public DeadlineNodeService(BusinessCalendarRepository calendars) {
        this.calendars = calendars;
    }

    public Map<String, Object> execute(Map<String, Object> configuration, Map<String, Object> variables) {
        Map<String, Object> result = new LinkedHashMap<>();
        try {
            String operation = text(configuration.get("operation"), "DEADLINE").toUpperCase();
            BusinessCalendar cal = calendarFor(text(resolved(configuration.get("calendar"), variables), null));
            if (cal == null) {
                result.put("success", false);
                result.put("error", "No business calendar found - "
                        + "create one under administration and select it here");
                return result;
            }

            LocalDateTime fromPos = timestamp(resolved(configuration.get("from"), variables), LocalDateTime.now());

            switch (operation) {
                case "DEADLINE": {
                    int days = number(resolved(configuration.get("workingDays"), variables), 1);
                    LocalDateTime deadline = plusWorkingDays(cal, fromPos, days);
                    result.put("success", true);
                    result.put("deadline", deadline);
                    result.put("deadlineIso", deadline.toString());
                    result.put("workingDays", days);
                    result.put("calendar", cal.getName());
                    return result;
                }
                case "BETWEEN": {
                    LocalDateTime until = timestamp(resolved(configuration.get("to"), variables), LocalDateTime.now());
                    result.put("success", true);
                    result.put("workingDays", workingDaysBetween(cal, fromPos, until));
                    result.put("calendar", cal.getName());
                    return result;
                }
                case "IS_OVERDUE": {
                    LocalDateTime deadline = timestamp(resolved(configuration.get("deadline"), variables), null);
                    if (deadline == null) {
                        result.put("success", false);
                        result.put("error", "IS_OVERDUE needs a deadline");
                        return result;
                    }
                    LocalDateTime now = LocalDateTime.now();
                    boolean exceeded = now.isAfter(deadline);
                    result.put("success", true);
                    result.put("overdue", exceeded);
                    result.put("workingDaysOverdue",
                            exceeded ? workingDaysBetween(cal, deadline, now) : 0);
                    result.put("deadlineIso", deadline.toString());
                    return result;
                }
                default:
                    result.put("success", false);
                    result.put("error", "Unknown operation: " + operation
                            + " (DEADLINE, BETWEEN or IS_OVERDUE)");
                    return result;
            }
        } catch (Exception e) {
            result.put("success", false);
            result.put("error", e.getMessage());
            return result;
        }
    }

    /** N working days on; counting starts at the next working day when the start day is none. */
    private LocalDateTime plusWorkingDays(BusinessCalendar cal, LocalDateTime fromPos, int days) {
        LocalDateTime run = fromPos;
        int pending = Math.max(days, 0);
        while (pending > 0) {
            run = run.plusDays(1);
            if (cal.isWorkingDay(run.toLocalDate())) {
                pending--;
            }
        }
        return run;
    }

    private long workingDaysBetween(BusinessCalendar cal, LocalDateTime fromPos, LocalDateTime until) {
        if (until.isBefore(fromPos)) {
            return -workingDaysBetween(cal, until, fromPos);
        }
        long counter = 0;
        LocalDate run = fromPos.toLocalDate();
        LocalDate endPos = until.toLocalDate();
        while (run.isBefore(endPos)) {
            run = run.plusDays(1);
            if (cal.isWorkingDay(run)) counter++;
        }
        return counter;
    }

    /** Calendar by name; without one, the single active calendar if there is exactly one. */
    private BusinessCalendar calendarFor(String name) {
        if (name != null && !name.isBlank()) {
            return calendars.findByName(name).filter(BusinessCalendar::isActive).orElse(null);
        }
        var active = calendars.findAll().stream().filter(BusinessCalendar::isActive).toList();
        return active.size() == 1 ? active.get(0) : null;
    }

    private LocalDateTime timestamp(Object raw, LocalDateTime standard) {
        if (raw == null || String.valueOf(raw).isBlank()) return standard;
        String text = String.valueOf(raw).trim();
        try {
            return LocalDateTime.parse(text);
        } catch (DateTimeParseException e) {
            try {
                return LocalDate.parse(text).atStartOfDay();
            } catch (DateTimeParseException e2) {
                return standard;
            }
        }
    }

    private Object resolved(Object raw, Map<String, Object> variables) {
        return WorkflowValueResolver.resolve(raw, variables);
    }

    private int number(Object raw, int standard) {
        if (raw == null) return standard;
        try {
            return (int) Double.parseDouble(String.valueOf(raw).trim());
        } catch (NumberFormatException e) {
            return standard;
        }
    }

    private String text(Object o, String standard) {
        return o == null || String.valueOf(o).isBlank() ? standard : String.valueOf(o);
    }
}
