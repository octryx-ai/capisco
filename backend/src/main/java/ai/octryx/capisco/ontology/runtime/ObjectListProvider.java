package ai.octryx.capisco.ontology.runtime;

import ai.octryx.capisco.appbuilder.provider.PageDataProvider;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Column;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.ColumnType;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract.Param;
import ai.octryx.capisco.ontology.OntologyDatasets.DatasetRef;
import ai.octryx.capisco.ontology.model.ObjectField;
import ai.octryx.capisco.ontology.model.ObjectType;
import org.springframework.stereotype.Component;

import java.util.*;

/**
 * Objects of one type for a page: id, title and the record fields the reader may see, one column {@code field.<key>}
 * per field. With {@code field} and {@code value} it lists the objects whose field holds that value.
 */
@Component
public class ObjectListProvider implements PageDataProvider {

    static final int MAX = 200;

    private final OntologyRuntime runtime;
    private final ObjectSearch search;
    private final ObjectFields fields;
    private final ObjectRows rows;

    public ObjectListProvider(OntologyRuntime runtime, ObjectSearch search, ObjectFields fields, ObjectRows rows) {
        this.runtime = runtime;
        this.search = search;
        this.fields = fields;
        this.rows = rows;
    }

    @Override public String id() { return "ontology.objects"; }

    @Override public String label() { return "objectFields.provider.label"; }

    @Override public String description() { return "objectFields.provider.description"; }

    @Override
    public List<Column> columns() {
        return List.of(new Column("object_type", ColumnType.string, "Type"), new Column("object_id", ColumnType.string, "Id"),
                new Column("title", ColumnType.string, "Title"));
    }

    @Override
    public List<Param> params() {
        return List.of(new Param("workspace", true, "Workspace", null, 100), new Param("type", true, "Object type", null, 100),
                new Param("q", false, "Search text", null, 100), new Param("field", false, "Field", null, 100),
                new Param("value", false, "Field value", null, 400));
    }

    @Override public Optional<String> unavailableReason() { return Optional.empty(); }

    @Override
    public PageProviderContract.Rows read(Map<String, String> params, int limit) {
        VisibleOntology ontology = runtime.visible(params.get("workspace"));
        ObjectType type = ontology.type(params.getOrDefault("type", ""))
                .orElseThrow(() -> new ObjectNotFoundException("No object type " + params.get("type")));
        int max = Math.max(1, Math.min(MAX, limit));
        String field = params.get("field");
        List<String[]> found = new ArrayList<>();
        if (field == null || field.isBlank()) {
            search.search(ontology, Objects.toString(params.get("q"), ""), type.key())
                    .forEach(h -> found.add(new String[]{h.type().key(), h.id(), h.title()}));
        }
        ObjectFields.ListFields list = fields.forList(ontology, type, found.stream().map(f -> f[1]).toList(), field, params.get("value"));
        if (list.matching() != null) found.addAll(titled(ontology, type, list.matching(), max));
        List<Map<String, Object>> out = new ArrayList<>();
        for (String[] hit : found.subList(0, Math.min(max, found.size()))) {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("object_type", hit[0]);
            row.put("object_id", hit[1]);
            row.put("title", hit[2]);
            Map<String, String> values = list.shown().getOrDefault(hit[1], Map.of());
            for (ObjectField f : list.fields()) row.put("field." + f.key(), values.get(f.key()));
            out.add(row);
        }
        return new PageProviderContract.Rows(out, found.size() > max, out.size() + " " + type.plural());
    }

    /** The visible objects among the ids, with titles, read through the type's dataset rules. */
    private List<String[]> titled(VisibleOntology ontology, ObjectType type, List<String> ids, int max) {
        if (ids.isEmpty() || type.abstractType()) return List.of();
        TypeHierarchy hierarchy = ontology.hierarchy();
        DatasetRef dataset = ontology.dataset(type.datasetKey());
        List<Object> keys = new ArrayList<>(ids.subList(0, Math.min(ids.size(), 1000)));
        Set<String> columns = new LinkedHashSet<>(List.of(type.keyColumn()));
        hierarchy.titleColumn(type.key()).filter(c -> dataset.knowsColumn(c)).ifPresent(columns::add);
        List<Map<String, Object>> found = rows.read(dataset.id(), ObjectSql.whereIn(dataset, columns, type.keyColumn(), keys), max);
        List<String> titles = new ObjectTitles(ontology, hierarchy, rows).titles(type, found, null);
        List<String[]> out = new ArrayList<>();
        for (int i = 0; i < found.size(); i++) {
            out.add(new String[]{type.key(), ObjectViewModel.text(found.get(i).get(type.keyColumn())), titles.get(i)});
        }
        return out;
    }
}
