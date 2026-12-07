package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.workflow.model.BusinessCalendar;
import ai.octryx.capisco.workflow.repository.BusinessCalendarRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Business calendars: readable by every signed-in user, changeable only by ADMIN (deadlines depend on them). */
@RestController
@RequestMapping("/api/business-calendars")
public class BusinessCalendarController {

    private final BusinessCalendarRepository repository;

    public BusinessCalendarController(BusinessCalendarRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public List<BusinessCalendar> allEntries() {
        return repository.findAll();
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@RequestBody BusinessCalendar calendars, Authentication auth) {
        if (calendars.getName() == null || calendars.getName().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "name is required"));
        }
        if (repository.findByName(calendars.getName()).isPresent()) {
            return ResponseEntity.badRequest().body(
                    Map.of("error", "A calendar named '" + calendars.getName() + "' already exists"));
        }
        List<String> problems = ai.octryx.capisco.workflow.service.BusinessTime.problems(calendars);
        if (!problems.isEmpty()) return ResponseEntity.badRequest().body(Map.of("error", String.join("; ", problems)));
        calendars.setUpdatedBy(auth != null ? auth.getName() : "system");
        return ResponseEntity.ok(repository.save(calendars));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> change(@PathVariable Long id, @RequestBody BusinessCalendar input,
                                     Authentication auth) {
        List<String> problems = ai.octryx.capisco.workflow.service.BusinessTime.problems(input);
        if (!problems.isEmpty()) return ResponseEntity.badRequest().body(Map.of("error", String.join("; ", problems)));
        return repository.findById(id).map(k -> {
            if (input.getName() != null) k.setName(input.getName());
            k.setDescription(input.getDescription());
            if (input.getWeekendDays() != null) k.setWeekendDays(input.getWeekendDays());
            if (input.getHolidays() != null) k.setHolidays(input.getHolidays());
            k.setTimeZone(input.getTimeZone());
            k.setWorkingHours(input.getWorkingHours());
            k.setTenantId(input.getTenantId());
            k.setActive(input.isActive());
            k.setUpdatedBy(auth != null ? auth.getName() : "system");
            return ResponseEntity.ok(repository.save(k));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        if (!repository.existsById(id)) return ResponseEntity.notFound().build();
        repository.deleteById(id);
        return ResponseEntity.noContent().build();
    }
}
