package ai.octryx.capisco.datamanagement.dataset.semantics;

import java.util.ArrayList;
import java.util.List;

/** Splits a metric expression into words, numbers, strings and operators. */
final class MetricTokenizer {
    /** kind: w word, n number, s string, o operator, ( ) , and e (end). */
    record Token(char kind, String text) {
        boolean is(String word) {
            return kind == 'w' && text.equalsIgnoreCase(word);
        }
    }

    private MetricTokenizer() {
    }

    static List<Token> tokenize(String s) {
        List<Token> out = new ArrayList<>();
        int i = 0;
        while (i < s.length()) {
            char c = s.charAt(i);
            if (Character.isWhitespace(c)) {
                i++;
            } else if (Character.isLetter(c) || c == '_') {
                int j = i;
                while (j < s.length() && (Character.isLetterOrDigit(s.charAt(j)) || s.charAt(j) == '_')) {
                    j++;
                }
                out.add(new Token('w', s.substring(i, j)));
                i = j;
            } else if (Character.isDigit(c)) {
                int j = i;
                while (j < s.length() && (Character.isDigit(s.charAt(j)) || s.charAt(j) == '.')) {
                    j++;
                }
                String n = s.substring(i, j);
                if (!n.matches("\\d{1,30}(\\.\\d{1,30})?")) {
                    throw MetricExpression.refused("bad number '" + n + "'");
                }
                out.add(new Token('n', n));
                i = j;
            } else if (c == '\'') {
                StringBuilder v = new StringBuilder();
                int j = i + 1;
                while (true) {
                    if (j >= s.length()) {
                        throw MetricExpression.refused("unterminated text");
                    }
                    if (s.charAt(j) == '\'') {
                        if (j + 1 < s.length() && s.charAt(j + 1) == '\'') {
                            v.append('\'');
                            j += 2;
                            continue;
                        }
                        break;
                    }
                    v.append(s.charAt(j++));
                }
                out.add(new Token('s', v.toString()));
                i = j + 1;
            } else if (c == '(' || c == ')' || c == ',') {
                out.add(new Token(c, String.valueOf(c)));
                i++;
            } else {
                String two = i + 1 < s.length() ? s.substring(i, i + 2) : "";
                if (two.equals("<=") || two.equals(">=") || two.equals("!=") || two.equals("<>")) {
                    out.add(new Token('o', two));
                    i += 2;
                } else if ("+-*/=<>".indexOf(c) >= 0) {
                    out.add(new Token('o', String.valueOf(c)));
                    i++;
                } else {
                    throw MetricExpression.refused("character '" + c + "'");
                }
            }
        }
        out.add(new Token('e', "end"));
        return out;
    }
}
