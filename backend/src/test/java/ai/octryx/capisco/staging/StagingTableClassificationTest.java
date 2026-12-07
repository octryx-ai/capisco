package ai.octryx.capisco.staging;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Every table the code declares must say whether staging carries it. Configuration such as tenant properties, aliases
 * and module bindings can stay behind in one environment without anybody noticing - the target then shows tenants
 * without their properties and modules without data.
 */
class StagingTableClassificationTest {

    private static final List<Pattern> DECLARATIONS = List.of(
            Pattern.compile("@Table\\s*\\(\\s*name\\s*=\\s*\"([a-z0-9_]+)\""),
            Pattern.compile("@JoinTable\\s*\\(\\s*name\\s*=\\s*\"([a-z0-9_]+)\""),
            Pattern.compile("@CollectionTable\\s*\\(\\s*name\\s*=\\s*\"([a-z0-9_]+)\""),
            Pattern.compile("CREATE TABLE IF NOT EXISTS\\s+([a-z0-9_]+)"));

    private static final Set<String> KINDS = Set.of("EXPORTED", "SOURCE", "ENVIRONMENT", "RUNTIME", "TODO");

    @Test
    @DisplayName("Every declared table is classified")
    void everyTableIsClassified() throws IOException {
        Map<String, String> classified = classification();
        Map<String, Path> declared = declaredTables();
        assertFalse(declared.isEmpty(), "no tables found - wrong source path?");
        List<String> missing = new ArrayList<>();
        declared.forEach((table, file) -> {
            if (!classified.containsKey(table)) missing.add(table + "  (" + file.getFileName() + ")");
        });
        assertTrue(missing.isEmpty(), "Tables without a staging classification - add them to "
                + "staging/table-classification.properties (EXPORTED/SOURCE/ENVIRONMENT/RUNTIME/TODO):\n  "
                + String.join("\n  ", missing));
    }

    @Test
    @DisplayName("Only known kinds, and no classification for a table that no longer exists")
    void classificationIsClean() throws IOException {
        Map<String, String> classified = classification();
        Set<String> declared = declaredTables().keySet();
        classified.forEach((table, kind) -> {
            assertTrue(KINDS.contains(kind), table + ": unknown kind " + kind);
            assertTrue(declared.contains(table), table + " is classified but declared nowhere any more");
        });
    }

    @Test
    @DisplayName("What is classified EXPORTED is actually touched by the export")
    void exportedMeansExported() throws IOException {
        StringBuilder exportCode = new StringBuilder();
        try (Stream<Path> files = Files.list(Path.of("src/main/java/ai/octryx/capisco/staging/service"))) {
            for (Path f : files.filter(p -> p.getFileName().toString().matches("(Export\\w*|Staging\\w*)\\.java")).toList()) {
                String code = Files.readString(f);
                // A Staging* class counts when it collects files for the export (ontology, icons, team work).
                if (f.getFileName().toString().startsWith("Export") || f.getFileName().toString().equals("StagingExportService.java")
                        || code.contains("void collect(")) exportCode.append(code);
            }
        }
        String export = exportCode.toString();
        StringBuilder modules = new StringBuilder();
        Path moduleRoot = Path.of("../modules");
        if (Files.isDirectory(moduleRoot)) {
            try (Stream<Path> files = Files.walk(moduleRoot)) {
                // A module's whole main code: its ModuleConfiguration may delegate (a module's evaluation settings
                // travel via EvaluationSettings).
                for (Path f : files.filter(p -> p.toString().endsWith(".java")
                        && p.toString().contains("/src/main/")).toList()) {
                    modules.append(Files.readString(f));
                }
            }
        }
        // Platform code may use the same SPI (connectors travel via ConnectorStagingConfiguration).
        try (Stream<Path> files = Files.walk(Path.of("src/main/java"))) {
            for (Path f : files.filter(p -> p.toString().endsWith(".java")).toList()) {
                String text = Files.readString(f);
                if (text.contains("implements ModuleConfiguration")) modules.append(text);
            }
        }
        List<String> notTouched = new ArrayList<>();
        classification().forEach((table, kind) -> {
            if (kind.equals("EXPORTED")
                    && !Pattern.compile("\\b" + table + "\\b").matcher(export + modules).find()) {
                notTouched.add(table);
            }
        });
        assertTrue(notTouched.isEmpty(), "Classified EXPORTED but not in the export code: " + notTouched);
    }

    private static Map<String, String> classification() throws IOException {
        Properties p = new Properties();
        try (InputStream in = StagingTableClassificationTest.class
                .getResourceAsStream("/staging/table-classification.properties")) {
            assertNotNull(in, "staging/table-classification.properties missing");
            p.load(new java.io.InputStreamReader(in, StandardCharsets.UTF_8));
        }
        Map<String, String> out = new TreeMap<>();
        // the value may carry a "# reason" after the kind
        p.forEach((k, v) -> out.put(String.valueOf(k).trim(), String.valueOf(v).split("#")[0].trim()));
        return out;
    }

    private static Map<String, Path> declaredTables() throws IOException {
        Map<String, Path> out = new TreeMap<>();
        List<Path> roots = new ArrayList<>(List.of(Path.of("src/main/java")));
        Path modules = Path.of("../modules");
        if (Files.isDirectory(modules)) {
            try (Stream<Path> dirs = Files.list(modules)) {
                dirs.map(d -> d.resolve("backend/src/main/java")).filter(Files::isDirectory).forEach(roots::add);
            }
        }
        for (Path root : roots) {
            try (Stream<Path> files = Files.walk(root)) {
                for (Path f : files.filter(p -> p.toString().endsWith(".java")).toList()) {
                    String text = Files.readString(f);
                    for (Pattern pattern : DECLARATIONS) {
                        Matcher m = pattern.matcher(text);
                        while (m.find()) out.putIfAbsent(m.group(1), f);
                    }
                }
            }
        }
        return out;
    }
}
