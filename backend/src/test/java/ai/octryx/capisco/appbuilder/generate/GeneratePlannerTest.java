package ai.octryx.capisco.appbuilder.generate;

import ai.octryx.capisco.appbuilder.generate.GeneratePlanner.Answer;
import ai.octryx.capisco.appbuilder.generate.GeneratePlanner.Column;
import ai.octryx.capisco.appbuilder.generate.GeneratePlanner.Dataset;
import org.junit.jupiter.api.Test;

import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class GeneratePlannerTest {

    private static final Dataset TICKETS = new Dataset("7", "tickets", "Support tickets", "ops.tickets", "org.postgresql.Driver", List.of(
        new Column("ticket_id", "id", null), new Column("created_at", "time", null), new Column("status", "category", null),
        new Column("queue_name", "category", null), new Column("amount", "number", null),
        new Column("bad name; drop table x", "category", null)));
    private static final Dataset ORDERS = new Dataset("8", "orders", "Shop orders", "shop.orders", "com.clickhouse.jdbc.ClickHouseDriver", List.of(
        new Column("ordered_at", "time", null), new Column("store", "category", null), new Column("amount", "number", null)));

    /** Scripted decider: answers by question id from a queue per call; unspecified choices pick the first option. */
    static final class Script implements GeneratePlanner.Decider {
        final Deque<Map<String, Answer>> calls = new ArrayDeque<>();
        final List<String> states = new ArrayList<>();
        Script then(Map<String, Answer> answers) { calls.add(answers); return this; }
        @Override public Map<String, Answer> ask(String state, Map<String, Map<String, Object>> questions) {
            states.add(state);
            Map<String, Answer> scripted = calls.isEmpty() ? Map.of() : calls.poll();
            Map<String, Answer> out = new LinkedHashMap<>();
            questions.forEach((id, q) -> {
                if (scripted.containsKey(id)) { out.put(id, scripted.get(id)); return; }
                if ("noul".equals(q.get("type"))) { out.put(id, new Answer("true", 0.99, Map.of("true", 0.99, "false", 0.01))); return; }
                String first = ((Map<?, ?>) q.get("criteria")).keySet().iterator().next().toString();
                out.put(id, new Answer(first, 0.99, Map.of(first, 0.99)));
            });
            return out;
        }
    }

    static Answer sure(String choice) { return new Answer(choice, 0.97, Map.of(choice, 0.97, "other", 0.03)); }

    @Test
    void splitsRequestsIntoVisualisations() {
        assertThat(GeneratePlanner.split("Open tickets per day and top 10 stores by amount"))
            .containsExactly("Open tickets per day", "top 10 stores by amount");
        assertThat(GeneratePlanner.split("Revenue per shop, Top 10")).containsExactly("Revenue per shop, Top 10");
        assertThat(GeneratePlanner.split("Number of tickets; revenue per month plus orders per region")).hasSize(3);
        assertThat(GeneratePlanner.topN("top 10 stores")).isEqualTo(10);
    }

    @Test
    void buildsLineAndBarTilesFromTheWordingWithoutAskingTheModel() {
        Script d = new Script();
        var r = new GeneratePlanner(d).propose("Open tickets per day and top 10 stores by amount", List.of(TICKETS, ORDERS), Map.of());

        assertThat(d.states).isEmpty(); // everything was in the wording
        assertThat(r.status()).isEqualTo("ready");
        @SuppressWarnings("unchecked") var tiles = (List<Map<String, Object>>) r.plan().get("tiles");
        assertThat(tiles).hasSize(2);
        @SuppressWarnings("unchecked") var q1 = (Map<String, Object>) tiles.get(0).get("query");
        assertThat(tiles.get(0)).containsEntry("widget", "chart").containsEntry("variant", "line");
        assertThat(q1.get("sql")).isEqualTo("SELECT date_trunc('day', created_at) AS period, count(*) AS value FROM ops.tickets GROUP BY 1 ORDER BY 1");
        assertThat(q1.get("datasetId")).isEqualTo(7L);
        @SuppressWarnings("unchecked") var q2 = (Map<String, Object>) tiles.get(1).get("query");
        assertThat(q2.get("sql")).isEqualTo("SELECT store AS category, sum(amount) AS value FROM shop.orders GROUP BY 1 ORDER BY 2 DESC LIMIT 10");
        assertThat(tiles.get(1).get("fields")).isEqualTo(Map.of("xField", "category", "yFields", "value"));
        assertThat(r.decisions()).filteredOn(x -> x.id().equals("p1.grain")).extracting(GeneratePlanner.Decision::reason).containsExactly("From your wording");
    }

    @Test
    void asksTheModelOnlyForWhatStaysOpenAndOnlyAmongFittingOptions() {
        Script d = new Script().then(Map.of("dataset", sure("7"), "measure", sure("amount")));
        var r = new GeneratePlanner(d).propose("average", List.of(TICKETS, ORDERS), Map.of());
        assertThat(d.states).hasSize(2);
        assertThat(d.states.get(1)).doesNotContain("drop table");
        assertThat(r.decisions()).filteredOn(x -> x.id().equals("p1.aggregation")).extracting(GeneratePlanner.Decision::choice).containsExactly("avg");
    }

    @Test
    void asksWhenUnsureAndTakesTheAnswerOnTheNextRound() {
        Answer unsure = new Answer("bar", 0.55, Map.of("bar", 0.55, "kpi", 0.40, "table", 0.05));
        Script d = new Script().then(Map.of("widget", unsure));
        var r = new GeneratePlanner(d).propose("tickets", List.of(TICKETS, ORDERS), Map.of());
        assertThat(r.status()).isEqualTo("needsAnswers");
        assertThat(r.questions()).extracting(GeneratePlanner.Question::id).contains("p1.widget");
        assertThat(r.questions().stream().filter(q -> q.id().equals("p1.widget")).findFirst().orElseThrow().options())
            .extracting(o -> o.get("value")).containsExactly("bar", "kpi", "table");

        Script again = new Script().then(Map.of("widget", unsure));
        var r2 = new GeneratePlanner(again).propose("tickets", List.of(TICKETS, ORDERS), Map.of("p1.widget", "kpi"));
        @SuppressWarnings("unchecked") var q = (Map<String, Object>) ((List<Map<String, Object>>) r2.plan().get("tiles")).get(0).get("query");
        assertThat(q.get("sql")).isEqualTo("SELECT count(*) AS value FROM ops.tickets");
    }

    @Test
    void answersNotDataWithoutAPlan() {
        Script d = new Script().then(Map.of("isData", new Answer("false", 0.1, Map.of("true", 0.1, "false", 0.9))));
        var r = new GeneratePlanner(d).propose("what is the weather", List.of(TICKETS, ORDERS), Map.of());
        assertThat(r.status()).isEqualTo("unsupported");
        assertThat(r.plan()).isNull();
    }

    @Test
    void everydayWordingFindsColumnsThroughTheGlossary() {
        var r = new GeneratePlanner(new Script()).propose("Revenue per shop, Top 10", List.of(TICKETS, ORDERS), Map.of());
        @SuppressWarnings("unchecked") var q = (Map<String, Object>) ((List<Map<String, Object>>) r.plan().get("tiles")).get(0).get("query");
        assertThat(q.get("sql")).isEqualTo("SELECT store AS category, sum(amount) AS value FROM shop.orders GROUP BY 1 ORDER BY 2 DESC LIMIT 10");
        assertThat(GenerateHints.words("Client purchase item months")).contains("customer", "order", "product", "month");
    }

    @Test
    void rejectsEmptyAndOverlongPrompts() {
        var p = new GeneratePlanner(new Script());
        assertThatThrownBy(() -> p.propose(" ", List.of(TICKETS), Map.of())).hasMessage("generate.invalidPrompt");
        assertThatThrownBy(() -> p.propose("x".repeat(1001), List.of(TICKETS), Map.of())).hasMessage("generate.invalidPrompt");
    }

    @Test
    void sqlBucketsPerDialectAndRejectsOddTableNames() {
        assertThat(GenerateSql.bucket("com.clickhouse.jdbc.ClickHouseDriver", "t", "week")).isEqualTo("toStartOfWeek(t)");
        assertThat(GenerateSql.bucket("org.postgresql.Driver", "t", "month")).isEqualTo("date_trunc('month', t)");
        assertThat(GenerateSql.source("ops.tickets", null)).isEqualTo("ops.tickets");
        assertThat(GenerateSql.source(null, "SELECT 1;")).isEqualTo("(\nSELECT 1\n) AS d");
        assertThatThrownBy(() -> GenerateSql.source("x; drop table y", null)).hasMessage("generate.unsupportedDataset");
    }
}
