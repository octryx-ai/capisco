package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;
import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** Imports environment variables, data sources and service connections without their secrets. */
final class ImportConnections {

    private final ImportDb db;
    private final ImportFieldComparison fields;

    ImportConnections(ImportDb db, ImportFieldComparison fields) {
        this.db = db;
        this.fields = fields;
    }

    /**
     * Variable: it gets registered, the value stays empty. That is exactly the point - the target environment learns
     * which values it needs and enters them itself.
     */
    String variable(JsonNode content) {
        String name = text(content, "name");
        if (name == null) return "skipped";
        if (db.idToName("environment_variable", name) == null) {
            db.em().createNativeQuery(
                    "INSERT INTO environment_variable (name, description, secret, uuid, updated_at) "
                            + "VALUES (:n, :b, :g, :u, now())")
                    .setParameter("n", name)
                    .setParameter("b", text(content, "description"))
                    .setParameter("g", content.has("secret") && content.get("secret").asBoolean())
                    .setParameter("u", UUID.randomUUID().toString())
                    .executeUpdate();
            return "created";
        }
        return "unchanged";
    }

    /**
     * Data source and service connection. If it is MISSING, it is created - with everything that is a setting, and
     * without what needs a value of its own here.
     */
    String connection(boolean source, JsonNode content, List<String> hints) {
        String table = source ? "datasources" : "service_connection";
        String name = text(content, "name");
        if (name == null) return "skipped";
        Long id = db.connectionId(table, content);

        List<String> columns = new ArrayList<>();
        List<String> placeholder = new ArrayList<>();
        Map<String, Object> values = new LinkedHashMap<>();
        content.fieldNames().forEachRemaining(field -> {
            if (field.startsWith("_") || field.equals("name") || !travels(content, field)) return;
            String column = COLUMNS_CONNECTION.get(field);
            if (column == null) return;
            columns.add(column);
            placeholder.add(":" + column);
            values.put(column, value(content, field));
        });

        if (id == null) {
            columns.add("name");
            placeholder.add(":name");
            values.put("name", name);
            if (!source) {
                // base_url is mandatory - without a value the creation would fail. A speaking placeholder is better
                // than no connection.
                values.putIfAbsent("base_url", "${" + variableName(name) + "_URL}");
                if (!columns.contains("base_url")) {
                    columns.add("base_url");
                    placeholder.add(":base_url");
                }
                values.putIfAbsent("auth_mode", "NONE");
                if (!columns.contains("auth_mode")) {
                    columns.add("auth_mode");
                    placeholder.add(":auth_mode");
                }
                values.putIfAbsent("uuid", UUID.randomUUID().toString());
                if (!columns.contains("uuid")) {
                    columns.add("uuid");
                    placeholder.add(":uuid");
                }
            }
            try {
                var q = db.em().createNativeQuery("INSERT INTO " + table + " ("
                        + String.join(", ", columns) + ") VALUES ("
                        + String.join(", ", placeholder) + ")");
                values.forEach(q::setParameter);
                q.executeUpdate();
            } catch (Exception e) {
                hints.add((source ? "datasource '" : "service connection '") + name
                        + "': could not be created (" + e.getMessage() + ")");
                return "skipped";
            }
            // Register the variables it points to along with it.
            for (String v : referencesIn(content)) {
                if (db.idToName("environment_variable", v) == null) {
                    db.em().createNativeQuery(
                            "INSERT INTO environment_variable (name, description, secret, uuid, updated_at) "
                                    + "VALUES (:n, :b, false, :u, now())")
                            .setParameter("n", v)
                            .setParameter("b", "used by " + name)
                            .setParameter("u", UUID.randomUUID().toString()).executeUpdate();
                }
            }
            hints.add((source ? "datasource '" : "service connection '") + name
                    + "': created - needs address and credentials here");
            return "created";
        }

        // Renamed at the source: found by its stable id, it takes the new name here and keeps everything this
        // environment configured for it.
        boolean renamed = false;
        String hereName = db.nameOf(table, id);
        if (!name.equals(hereName)) {
            if (db.idToName(table, name) != null) {
                hints.add((source ? "datasource '" : "service connection '") + hereName
                        + "': not renamed to '" + name + "' - that name is taken here");
            } else {
                db.em().createNativeQuery("UPDATE " + table + " SET name = :n WHERE id = :id")
                        .setParameter("n", name).setParameter("id", id).executeUpdate();
                hints.add((source ? "datasource '" : "service connection '") + hereName
                        + "': renamed to '" + name + "', its configuration here kept");
                renamed = true;
            }
        }
        List<String> differing = fields.compareConnectionFields(table, id, content);
        if (differing.isEmpty()) return renamed ? "changed" : "unchanged";
        List<String> records = new ArrayList<>();
        for (String column : columns) records.add(column + " = :" + column);
        var q = db.em().createNativeQuery("UPDATE " + table + " SET "
                + String.join(", ", records) + " WHERE id = :id");
        values.forEach(q::setParameter);
        q.setParameter("id", id);
        q.executeUpdate();
        return "changed";
    }

    Set<String> referencesIn(JsonNode content) {
        Set<String> names = new LinkedHashSet<>();
        java.util.regex.Matcher m = java.util.regex.Pattern
                .compile("\\$\\{([A-Za-z0-9_.\\-]+)}").matcher(content.toString());
        while (m.find()) names.add(m.group(1));
        return names;
    }
}
