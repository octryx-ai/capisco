package ai.octryx.capisco.datamanagement.undo;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** The scripts that would put changed data back. Read-only on purpose. */
@RestController
@RequestMapping("/api/data-undo")
@PreAuthorize("hasRole('ADMIN')")
public class DataUndoController {

    private final DataUndoService undo;

    public DataUndoController(DataUndoService undo) {
        this.undo = undo;
    }

    @GetMapping
    public Map<String, Object> list(@RequestParam(name = "dataSourceId", required = false)
                                    Long dataSourceId,
                                    @RequestParam(name = "limit", defaultValue = "50") int limit) {
        List<Map<String, Object>> rows = undo.list(dataSourceId, limit);
        return Map.of("undos", rows, "count", rows.size(),
                "message", rows.isEmpty()
                        ? "No data write has been recorded with an undo script yet."
                        : rows.size() + " write" + (rows.size() == 1 ? "" : "s") + " with the"
                                + " rows kept as they were. The scripts are for reading and"
                                + " running by hand - restoring can fail in ways only a person"
                                + " can judge.");
    }
}
