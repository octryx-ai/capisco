package ai.octryx.capisco.ontology;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

/** An OntologyVersionRepository over a list, with just the queries the services use. */
public final class InMemoryVersions {

    public final List<OntologyVersion> rows = new ArrayList<>();

    public OntologyVersionRepository repository() {
        return (OntologyVersionRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{OntologyVersionRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                    case "save", "saveAndFlush" -> {
                        if (!rows.contains(args[0])) rows.add((OntologyVersion) args[0]);
                        yield args[0];
                    }
                    case "delete" -> rows.remove(args[0]);
                    case "findByOntologyIdOrderByVersionNumberDesc" -> rows.stream()
                            .filter(v -> v.getOntologyId().equals(args[0]))
                            .sorted(Comparator.comparingInt(OntologyVersion::getVersionNumber).reversed()).toList();
                    case "findFirstByOntologyIdAndState" -> rows.stream()
                            .filter(v -> v.getOntologyId().equals(args[0]) && v.getState() == args[1]).findFirst();
                    case "findByOntologyIdAndVersionNumber" -> rows.stream()
                            .filter(v -> v.getOntologyId().equals(args[0]) && v.getVersionNumber() == (int) args[1]).findFirst();
                    case "findByState" -> rows.stream().filter(v -> v.getState() == args[0]).toList();
                    case "highestVersion" -> rows.stream().filter(v -> v.getOntologyId().equals(args[0]))
                            .mapToInt(OntologyVersion::getVersionNumber).max().orElse(0);
                    case "toString" -> "InMemoryVersions";
                    default -> throw new UnsupportedOperationException(method.getName());
                });
    }

    public Optional<OntologyVersion> state(OntologyVersion.State state) {
        return rows.stream().filter(v -> v.getState() == state).findFirst();
    }
}
