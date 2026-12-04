package ai.octryx.capisco.application;

import ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor;
import ai.octryx.capisco.moduleapi.ModuleDataSourceNeed;
import ai.octryx.capisco.moduleapi.ModuleDataSourceNotBoundException;
import ai.octryx.capisco.moduleapi.ModuleMenuItem;
import ai.octryx.capisco.application.model.ModuleDataSourceBindingEntity;
import ai.octryx.capisco.application.repository.ModuleDataSourceBindingRepository;
import ai.octryx.capisco.application.service.ModuleDataSourceService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * A module says which data it needs, the installation says where it is: an unbound need fails by name,
 * a bound one reaches the operator's data source. Modules, keys and sources are invented.
 */
class ModuleDataSourceBindingTest {

    private static final String KEY = "alpha-warehouse";

    @Test
    @DisplayName("An unbound need fails with the key in the message, not with a null pointer")
    void unboundNeedNamesItself() {
        // Its own exception type, so the operator learns which key to bind instead of a null pointer.
        Store store = new Store();

        ModuleDataSourceNotBoundException failure = assertThrows(
                ModuleDataSourceNotBoundException.class,
                () -> store.service(descriptor("alpha", need(KEY, "the warehouse tables"))).require(KEY));

        assertEquals(KEY, failure.getNeedKey());
        assertTrue(failure.getMessage().contains(KEY), failure.getMessage());
        assertTrue(failure.getMessage().contains("the warehouse tables"),
                "and the module's own description of the need, so the operator knows what to pick: "
                + failure.getMessage());
    }

    @Test
    @DisplayName("find() reports the unbound need as a state instead of throwing")
    void unboundNeedIsAlsoAvailableAsAState() {
        // A status screen has to be able to say "not configured yet" without
        // catching an exception to find that out.
        Store store = new Store();
        assertTrue(store.service(descriptor("alpha", need(KEY, "the warehouse tables"))).find(KEY).isEmpty());
    }

    @Test
    @DisplayName("A bound need resolves to the data source the operator picked, with its schema")
    void boundNeedResolves() {
        Store store = new Store();
        store.dataSource(1L, "warehouse-live", "wh");
        ModuleDataSourceService service = store.service(descriptor("alpha", need(KEY, "the warehouse tables")));

        service.bind(KEY, 1L, "operator");

        assertEquals("warehouse-live", service.require(KEY).getDataSourceName());
        assertEquals("wh", service.require(KEY).getSchema(),
                "the schema travels with the binding - it is an environment value like the address");
    }

    @Test
    @DisplayName("A data source deleted after the binding fails by name, not silently")
    void deletedDataSourceIsNotSilent() {
        // The state an operator produces by tidying up data sources. Without
        // this branch the module would resolve to nothing and report an empty
        // database, which reads as "there is no data" instead of "your binding
        // is gone".
        Store store = new Store();
        store.dataSource(1L, "warehouse-live", "wh");
        ModuleDataSourceService service = store.service(descriptor("alpha", need(KEY, "the warehouse tables")));
        service.bind(KEY, 1L, "operator");

        store.remove(1L);

        ModuleDataSourceNotBoundException failure =
                assertThrows(ModuleDataSourceNotBoundException.class, () -> service.require(KEY));
        assertEquals(KEY, failure.getNeedKey());
        assertTrue(failure.getMessage().contains(KEY), failure.getMessage());
    }

    @Test
    @DisplayName("The administration screen reports a binding whose data source vanished")
    void vanishedDataSourceIsVisibleInTheOverview() {
        Store store = new Store();
        store.dataSource(1L, "warehouse-live", "wh");
        ModuleDataSourceService service = store.service(descriptor("alpha", need(KEY, "the warehouse tables")));
        service.bind(KEY, 1L, "operator");
        store.remove(1L);

        ModuleDataSourceService.NeedView view = service.needsWithBindings().get(0);
        assertTrue(view.dataSourceMissing());
        assertEquals(KEY, view.key());
    }

    @Test
    @DisplayName("A key no installed module declares cannot be bound")
    void unknownKeyIsRefused() {
        // A binding for a key nobody asks for is a row that does nothing and
        // looks like it does something. Refusing it keeps the administration
        // screen a list of real questions.
        Store store = new Store();
        store.dataSource(1L, "warehouse-live", "wh");
        ModuleDataSourceService service = store.service(descriptor("alpha", need(KEY, "the warehouse tables")));

        assertThrows(IllegalArgumentException.class, () -> service.bind("something-else", 1L, "operator"));
    }

    @Test
    @DisplayName("A module that declares no need changes nothing")
    void noNeedNoRow() {
        // The default of the SPI method: a module that does not override it never asks for a data source.
        Store store = new Store();
        ModuleDataSourceService service = store.service(descriptor("alpha"));

        assertTrue(service.needsWithBindings().isEmpty());
        assertTrue(service.declaredNeeds().isEmpty());
    }

    @Test
    @DisplayName("Two modules claiming the same key do not silently share one binding")
    void duplicateKeyStaysWithTheFirstClaimant() {
        // Not resolved, refused: one binding answering for two modules means
        // nobody can see which module the operator was configuring. The first
        // claimant keeps the key and the conflict is logged; what must never
        // happen is the second one quietly inheriting the answer.
        Store store = new Store();
        ModuleDataSourceService service = store.service(
                descriptor("alpha", need(KEY, "the warehouse tables")),
                descriptor("beta", need(KEY, "something else entirely")));

        assertEquals("alpha", service.declaredNeeds().get(KEY));
        assertEquals(1, service.declaredNeeds().size());
    }

    @Test
    @DisplayName("Unbinding removes the answer and the need goes back to unanswered")
    void unbindingIsPossible() {
        Store store = new Store();
        store.dataSource(1L, "warehouse-live", "wh");
        ModuleDataSourceService service = store.service(descriptor("alpha", need(KEY, "the warehouse tables")));
        service.bind(KEY, 1L, "operator");

        service.unbind(KEY);

        assertTrue(service.find(KEY).isEmpty());
        assertFalse(service.needsWithBindings().get(0).dataSourceMissing(),
                "an unbound need is not a broken binding");
    }

    // ------------------------------------------------------------------ Setup

    private static ModuleDataSourceNeed need(String key, String description) {
        return new ModuleDataSourceNeed(key, description);
    }

    private static CapiscoModuleDescriptor descriptor(String id, ModuleDataSourceNeed... needs) {
        return new CapiscoModuleDescriptor() {
            @Override public String getId() { return id; }
            @Override public String getName() { return id; }
            @Override public String getVersion() { return "1.0.0"; }
            @Override public String getDescription() { return id; }
            @Override public String getIcon() { return "Box"; }
            @Override public String getColor() { return "#2563eb"; }
            @Override public String getStartPath() { return "/" + id; }
            @Override public List<ModuleMenuItem> getMenuItems() { return List.of(); }
            @Override public List<ModuleDataSourceNeed> getDataSourceNeeds() { return List.of(needs); }
        };
    }

    /**
     * A store that stores. The pool is the one piece that is faked away: it
     * would open a socket, and none of the rules above are about a socket.
     */
    private static final class Store {
        private final List<ModuleDataSourceBindingEntity> bindings = new ArrayList<>();
        private final List<DataSource> sources = new ArrayList<>();
        private final AtomicLong ids = new AtomicLong(1000);

        void dataSource(Long id, String name, String schema) {
            DataSource ds = new DataSource();
            ds.setId(id);
            ds.setName(name);
            ds.setSchema(schema);
            ds.setHost("db.invalid");
            ds.setPort(5432);
            ds.setDatabase("warehouse");
            ds.setUsername("reader");
            sources.add(ds);
        }

        void remove(Long id) {
            sources.removeIf(s -> s.getId().equals(id));
        }

        ModuleDataSourceService service(CapiscoModuleDescriptor... descriptors) {
            return new ModuleDataSourceService(List.of(descriptors), bindingRepository(),
                    dataSourceRepository(), new FakePool(), tenantFilter());
        }

        private ModuleDataSourceBindingRepository bindingRepository() {
            return (ModuleDataSourceBindingRepository) Proxy.newProxyInstance(
                    getClass().getClassLoader(),
                    new Class<?>[]{ModuleDataSourceBindingRepository.class},
                    (proxy, method, args) -> switch (method.getName()) {
                        case "findByNeedKey" -> bindings.stream()
                                .filter(b -> b.getNeedKey().equals(args[0])).findFirst();
                        case "findByModuleId" -> bindings.stream()
                                .filter(b -> b.getModuleId().equals(args[0])).toList();
                        case "findByDataSourceId" -> bindings.stream()
                                .filter(b -> b.getDataSourceId().equals(args[0])).toList();
                        case "findAll" -> List.copyOf(bindings);
                        case "save" -> {
                            ModuleDataSourceBindingEntity saved = (ModuleDataSourceBindingEntity) args[0];
                            if (saved.getId() == null) {
                                saved.setId(ids.incrementAndGet());
                                bindings.add(saved);
                            }
                            yield saved;
                        }
                        case "delete" -> {
                            bindings.remove((ModuleDataSourceBindingEntity) args[0]);
                            yield null;
                        }
                        default -> null;
                    });
        }

        private DataSourceRepository dataSourceRepository() {
            return (DataSourceRepository) Proxy.newProxyInstance(
                    getClass().getClassLoader(),
                    new Class<?>[]{DataSourceRepository.class},
                    (proxy, method, args) -> switch (method.getName()) {
                        case "findById" -> sources.stream()
                                .filter(s -> s.getId().equals(args[0])).findFirst();
                        case "findByName" -> sources.stream()
                                .filter(s -> s.getName().equals(args[0])).findFirst();
                        case "findAll" -> List.copyOf(sources);
                        default -> Optional.empty();
                    });
        }
    }

    /**
     * The tenant filter the binding hands to its accessors.
     *
     * <p>Real, not faked, and it does nothing here: none of the rules in this
     * file is about the separation - that is
     * {@code ModuleReadIsSeparatedTest} - but the service needs the same
     * collaborator it has in the application, so that this test cannot pass
     * against a wiring the application does not have.
     */
    private static ai.octryx.capisco.tenant.TenantFilterService tenantFilter() {
        return new ai.octryx.capisco.tenant.TenantFilterService(
                new ai.octryx.capisco.tenant.TenantContextService(
                        emptyRepository(ai.octryx.capisco.user.UserRepository.class),
                        emptyRepository(ai.octryx.capisco.tenant.TenantRepository.class)),
                new ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier());
    }

    @SuppressWarnings("unchecked")
    private static <T> T emptyRepository(Class<T> type) {
        return (T) Proxy.newProxyInstance(ModuleDataSourceBindingTest.class.getClassLoader(),
                new Class<?>[]{type}, (proxy, method, args) ->
                        method.getReturnType() == Optional.class ? Optional.empty()
                                : List.class.isAssignableFrom(method.getReturnType()) ? List.of()
                                : null);
    }

    /** Hands back a connection source without ever connecting to anything. */
    private static final class FakePool
            extends ai.octryx.capisco.datamanagement.datasource.service.PooledDataSourceProvider {

        private FakePool() {
            super(new ai.octryx.capisco.environment.EnvironmentVariableService(null));
        }

        @Override
        public javax.sql.DataSource forValue(DataSource ds, String url, String user, String password) {
            return (javax.sql.DataSource) Proxy.newProxyInstance(
                    getClass().getClassLoader(), new Class<?>[]{javax.sql.DataSource.class},
                    (proxy, method, args) -> null);
        }
    }
}
