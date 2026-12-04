package ai.octryx.capisco.assistant;

import org.junit.jupiter.api.Test;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

class AssistantModelCatalogTest {
    @Test void labelsAndRegionsCanBeRenamedButAliasesStayFixed() {
        var models=AssistantModelCatalog.relabel("default=Team model|EU gateway, local=On-prem model");
        assertEquals(List.of("default","reasoning","fast","local"),models.stream().map(AssistantModelCatalog.Model::alias).toList());
        assertEquals(new AssistantModelCatalog.Model("default","Team model","EU gateway",true),models.get(0));
        assertEquals(new AssistantModelCatalog.Model("local","On-prem model","Self-hosted",true),models.get(3));
        assertEquals(AssistantModelCatalog.BUILT_IN.get(2),models.get(2));
        assertThrows(IllegalArgumentException.class,()->AssistantModelCatalog.relabel("provider/route=Spoof"));
        assertThrows(IllegalArgumentException.class,()->AssistantModelCatalog.relabel("no-separator"));
    }
}
