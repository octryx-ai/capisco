package ai.octryx.capisco.datamanagement.modelling;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Shared lookups and quoting for the schema diff passes. */
final class SchemaDiffMetadata {

    private SchemaDiffMetadata() {
    }

    /** A partition's columns and keys are its parent's, so they are not counted. */
    static boolean belongsToAPartition(SchemaObject object,
                                               Map<String, SchemaObject> live) {
        if (SchemaObject.PARTITION.equals(object.kind())) {
            return false;
        }
        if (Boolean.TRUE.equals(object.facts().get("inherited"))
                || Boolean.TRUE.equals(object.facts().get("onPartition"))) {
            return true;
        }
        Object table = object.facts().get("table");
        return table != null && isPartition(live, String.valueOf(table));
    }

    /** A partition of a table whose model carries a policy is claimed by it. */
    static boolean claimedByAPolicy(SchemaObject object,
                                            Map<String, SchemaObject> wanted) {
        if (!SchemaObject.PARTITION.equals(object.kind())) {
            return false;
        }
        SchemaObject parent = wanted.get(SchemaObject.TABLE + ":"
                + String.valueOf(object.facts().get("parent")).toLowerCase(Locale.ROOT));
        try {
            return PartitionPolicy.of(parent) != null;
        } catch (IllegalArgumentException e) {
            // A policy that cannot be read claims nothing.
            return false;
        }
    }

    /** Whether this name is a partition rather than a table in its own right. */
    static boolean isPartition(Map<String, SchemaObject> objects, String table) {
        for (SchemaObject object : of(objects, SchemaObject.PARTITION)) {
            if (table.equals(object.name().substring(object.name().indexOf('/') + 1))) {
                return true;
            }
        }
        return false;
    }

    /**
     * Whether the new type holds less than the old one, compared by declared length so that
     * differing type names are covered too.
     */
    static boolean narrowing(String from, String to) {
        int fromLength = declaredLength(from);
        int toLength = declaredLength(to);
        return fromLength != 0 && toLength > 0 && (fromLength < 0 || toLength < fromLength);
    }

    /** The length in a type's parentheses: -1 unbounded, 0 not a sized type. */
    static int declaredLength(String type) {
        String text = type == null ? "" : type.trim().toLowerCase(Locale.ROOT);
        boolean sized = text.startsWith("character") || text.startsWith("varchar")
                || text.startsWith("char") || text.startsWith("text")
                || text.startsWith("bit") || text.startsWith("numeric")
                || text.startsWith("decimal");
        if (!sized) {
            return 0;
        }
        java.util.regex.Matcher matcher =
                java.util.regex.Pattern.compile("\\((\\d+)").matcher(text);
        return matcher.find() ? Integer.parseInt(matcher.group(1)) : -1;
    }

    static List<SchemaObject> of(Map<String, SchemaObject> objects, String kind) {
        return objects.values().stream().filter(o -> kind.equals(o.kind())).toList();
    }

    static List<String> leavesOf(SchemaFingerprint.Snapshot actual, String table) {
        List<String> leaves = new ArrayList<>();
        for (SchemaObject object : actual.objects()) {
            if (SchemaObject.PARTITION.equals(object.kind())
                    && table.equals(String.valueOf(object.facts().get("parent")))) {
                leaves.add(object.name().substring(object.name().indexOf('/') + 1));
            }
        }
        return leaves;
    }

    static boolean partitioned(SchemaFingerprint.Snapshot actual, String table) {
        SchemaObject object = actual.byKey()
                .get(SchemaObject.TABLE + ":" + table.toLowerCase(Locale.ROOT));
        return object != null && Boolean.TRUE.equals(object.facts().get("partitioned"));
    }

    static long rowsOf(SchemaFingerprint.Snapshot actual, String table) {
        SchemaObject object = actual.byKey()
                .get(SchemaObject.TABLE + ":" + table.toLowerCase(Locale.ROOT));
        return object == null ? -1 : asLong(object.facts().get("approxRows"));
    }

    static long bytesOf(SchemaFingerprint.Snapshot actual, String table) {
        SchemaObject object = actual.byKey()
                .get(SchemaObject.TABLE + ":" + table.toLowerCase(Locale.ROOT));
        return object == null ? -1 : asLong(object.facts().get("bytes"));
    }

    static long asLong(Object value) {
        return value instanceof Number number ? number.longValue() : -1;
    }

    static String shortName(String qualifiedName) {
        int dot = qualifiedName.lastIndexOf('.');
        return dot < 0 ? qualifiedName : qualifiedName.substring(dot + 1);
    }

    static String qualified(String schema, String name) {
        return quote(schema) + "." + quote(shortName(name));
    }

    /** Quoted only where it has to be, so a plan stays readable. */
    static String quote(String identifier) {
        return identifier.matches("[a-z_][a-z0-9_]*") ? identifier : "\"" + identifier + "\"";
    }
}
