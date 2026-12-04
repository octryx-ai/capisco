package ai.octryx.capisco.workflow.service;

import java.util.Collection;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

/** Condition evaluation of decision table rules. */
final class DecisionTableConditions {

    private DecisionTableConditions() {
    }

    /** Literals true/false, == and != on text, >, <, >=, <= on numbers; other non-empty text is truthy. */
    static boolean evaluateCondition(String expr) {
        if (expr == null || expr.isBlank()) return true;
        String e = expr.trim();
        if ("true".equalsIgnoreCase(e)) return true;
        if ("false".equalsIgnoreCase(e)) return false;

        try {
            if (e.contains("==")) {
                String[] parts = e.split("==", 2);
                return normalize(parts[0]).equals(normalize(parts[1]));
            }
            if (e.contains("!=")) {
                String[] parts = e.split("!=", 2);
                return !normalize(parts[0]).equals(normalize(parts[1]));
            }
            if (e.contains(">=")) {
                String[] p = e.split(">=", 2);
                return toDouble(p[0]) >= toDouble(p[1]);
            }
            if (e.contains("<=")) {
                String[] p = e.split("<=", 2);
                return toDouble(p[0]) <= toDouble(p[1]);
            }
            if (e.contains(">")) {
                String[] p = e.split(">", 2);
                return toDouble(p[0]) > toDouble(p[1]);
            }
            if (e.contains("<")) {
                String[] p = e.split("<", 2);
                return toDouble(p[0]) < toDouble(p[1]);
            }
            return !e.isBlank();
        } catch (Exception ex) {
            return false;
        }
    }

    /** Compares a data value with a rule cell under EQUALS, NOT_EQUALS, the numeric operators, CONTAINS or IN. */
    static boolean compareByOperator(Object left, String operator, String rightRaw) {
        String rightNorm = normalize(String.valueOf(rightRaw));
        switch (operator) {
            case "EQUALS":
                return equalsNormalized(left, rightNorm);
            case "NOT_EQUALS":
                return !equalsNormalized(left, rightNorm);
            case "GREATER_THAN":
                return toDoubleObj(left) > toDouble(rightNorm);
            case "LESS_THAN":
                return toDoubleObj(left) < toDouble(rightNorm);
            case "GREATER_EQUAL":
                return toDoubleObj(left) >= toDouble(rightNorm);
            case "LESS_EQUAL":
                return toDoubleObj(left) <= toDouble(rightNorm);
            case "CONTAINS":
                if (left == null) return false;
                if (left instanceof Collection) {
                    return ((Collection<?>) left).stream().anyMatch(v -> Objects.equals(String.valueOf(v), rightNorm));
                }
                return String.valueOf(left).contains(rightNorm);
            case "IN":
                Set<String> set = new HashSet<>();
                for (String s : rightNorm.split(",")) set.add(normalize(s.trim()));
                return set.contains(String.valueOf(toComparable(left)));
            default:
                return Objects.equals(toComparable(left), toComparable(rightNorm));
        }
    }

    /** Equality across types: data often holds 210 where the rule, typed into the editor, holds "210". */
    private static boolean equalsNormalized(Object left, String rightNorm) {
        Object links = toComparable(left);
        if (Objects.equals(links, toComparable(rightNorm))) {
            return true;
        }
        if (links == null || rightNorm == null) {
            return false;
        }
        String l = String.valueOf(links).trim();
        String r = rightNorm.trim();
        if (l.equalsIgnoreCase(r)) {
            return true;
        }
        try {
            return Double.compare(Double.parseDouble(l), Double.parseDouble(r)) == 0;
        } catch (NumberFormatException e) {
            return false;
        }
    }

    private static Object toComparable(Object o) {
        if (o == null) return null;
        if (o instanceof Number || o instanceof Boolean) return o;
        return normalize(String.valueOf(o));
    }

    private static double toDoubleObj(Object o) {
        if (o == null) return 0d;
        if (o instanceof Number) return ((Number) o).doubleValue();
        return toDouble(String.valueOf(o));
    }

    private static String normalize(String s) {
        String t = s.trim();
        if ((t.startsWith("\"") && t.endsWith("\"")) || (t.startsWith("'") && t.endsWith("'"))) {
            return t.substring(1, t.length()-1);
        }
        return t;
    }

    private static double toDouble(String s) {
        String t = normalize(s);
        return Double.parseDouble(t);
    }
}
