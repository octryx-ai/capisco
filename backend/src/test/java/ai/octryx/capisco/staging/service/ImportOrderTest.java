package ai.octryx.capisco.staging.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertTrue;

class ImportOrderTest {

    @Test
    @DisplayName("Layouts and flow graphs come after the datasets they name, pages before them")
    void mostSpecificPrefixWins() {
        int pages = ImportKinds.rank("pages/a.json");
        int datasets = ImportKinds.rank("datasets/shop_orders.json");
        int layouts = ImportKinds.rank("pages/layout/a.json");
        int graphs = ImportKinds.rank("workflows/graph/a.json");
        int datasources = ImportKinds.rank("datasources/demo-db.json");
        assertTrue(pages < datasets, "page records first");
        assertTrue(datasources < datasets, "datasets need their data source");
        assertTrue(datasets < layouts, "a layout names datasets");
        assertTrue(datasets < graphs, "a flow names datasets");
    }
}
