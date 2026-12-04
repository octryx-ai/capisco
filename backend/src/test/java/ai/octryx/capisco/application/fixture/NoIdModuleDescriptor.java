package ai.octryx.capisco.application.fixture;

/** Test-only: a module descriptor whose id cannot be read - it must be left out without stopping the host. */
public class NoIdModuleDescriptor extends SampleModuleDescriptor {
    @Override public String getId() { throw new IllegalStateException("broken on purpose"); }
}
