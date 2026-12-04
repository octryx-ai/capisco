package ai.octryx.capisco.appbuilder.query;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Tokenizer of the grid hull: refuses comments, backslashes and unknown characters outright. */
final class WrapperTokens {

    private WrapperTokens() {
    }

    record Token(String kind, String text) {
        String upper() {
            return text.toUpperCase(Locale.ROOT);
        }
    }

    static List<Token> tokenize(String s) {
        List<Token> out = new ArrayList<>();
        int i = 0;
        while (i < s.length()) {
            char c = s.charAt(i);
            if (Character.isWhitespace(c)) {
                i++;
            } else if (s.startsWith("--", i) || s.startsWith("/*", i) || c == '#' || c == '`' || c == ';' || c == '\\') {
                throw WrapperGrammar.refused("comments, backticks, backslashes and ';' are not allowed");
            } else if (c == '\'') {
                int j = i + 1;
                StringBuilder v = new StringBuilder();
                while (true) {
                    if (j >= s.length()) {
                        throw WrapperGrammar.refused("unterminated string");
                    }
                    char d = s.charAt(j);
                    if (d == '\\') {
                        throw WrapperGrammar.refused("a backslash in a string");
                    }
                    if (d == '\'') {
                        if (j + 1 < s.length() && s.charAt(j + 1) == '\'') {
                            v.append('\'');
                            j += 2;
                            continue;
                        }
                        break;
                    }
                    v.append(d);
                    j++;
                }
                out.add(new Token("string", v.toString()));
                i = j + 1;
            } else if (c == '"') {
                int j = s.indexOf('"', i + 1);
                if (j < 0 || j == i + 1) {
                    throw WrapperGrammar.refused("bad quoted name");
                }
                out.add(new Token("name", s.substring(i + 1, j)));
                i = j + 1;
            } else if (Character.isDigit(c)) {
                int j = i;
                while (j < s.length() && (Character.isDigit(s.charAt(j)) || s.charAt(j) == '.')) {
                    j++;
                }
                out.add(new Token("number", s.substring(i, j)));
                i = j;
            } else if (Character.isLetter(c) || c == '_') {
                int j = i;
                while (j < s.length() && (Character.isLetterOrDigit(s.charAt(j)) || s.charAt(j) == '_')) {
                    j++;
                }
                out.add(new Token("word", s.substring(i, j)));
                i = j;
            } else {
                String two = i + 1 < s.length() ? s.substring(i, i + 2) : "";
                if (two.equals("<=") || two.equals(">=") || two.equals("<>") || two.equals("!=") || two.equals("||")) {
                    out.add(new Token("op", two));
                    i += 2;
                } else if ("()".indexOf(c) >= 0) {
                    out.add(new Token(String.valueOf(c), String.valueOf(c)));
                    i++;
                } else if ("=<>,.*?+-".indexOf(c) >= 0) {
                    out.add(new Token("op", String.valueOf(c)));
                    i++;
                } else {
                    throw WrapperGrammar.refused("character '" + c + "'");
                }
            }
        }
        return out;
    }
}
