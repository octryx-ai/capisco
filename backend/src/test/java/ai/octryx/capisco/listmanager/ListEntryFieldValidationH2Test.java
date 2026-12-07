package ai.octryx.capisco.listmanager;

import ai.octryx.capisco.appbuilder.model.MappingItem;
import ai.octryx.capisco.appbuilder.model.MappingList;
import ai.octryx.capisco.appbuilder.repository.MappingListRepository;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.listmanager.dto.ListEntryDTO;
import ai.octryx.capisco.listmanager.model.*;
import ai.octryx.capisco.listmanager.repository.ColumnDefinitionRepository;
import ai.octryx.capisco.listmanager.repository.ListDefinitionRepository;
import ai.octryx.capisco.listmanager.repository.ListEntryRepository;
import ai.octryx.capisco.listmanager.service.ListColumnService;
import ai.octryx.capisco.listmanager.service.ListManagementService;
import ai.octryx.capisco.role.AppRole;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.data.jpa.repository.support.JpaRepositoryFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.SharedEntityManagerCreator;
import org.springframework.orm.jpa.persistenceunit.PersistenceManagedTypes;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.transaction.support.TransactionTemplate;

import javax.sql.DataSource;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Changing an entry that already has values, against the real JPA mapping (H2, unique_entry_column on (entry_id,
 * column_definition_id)), through the List Management edit. Existing value rows are changed in place, a row is inserted
 * only for a column without one and deleted only for a value that is removed.
 */
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ListEntryFieldValidationH2Test {

    static final LocalDate TODAY = LocalDate.now(ZoneOffset.UTC);

    AnnotationConfigApplicationContext context;
    JdbcTemplate jdbc;
    TransactionTemplate tx;
    ListManagementService lists;
    long tenantId;
    long userId;
    long listId;

    @Configuration
    @EnableTransactionManagement(proxyTargetClass = true)
    static class Config {
        @Bean LocalContainerEntityManagerFactoryBean entityManagerFactory(DataSource ds) {
            var factory = new LocalContainerEntityManagerFactoryBean();
            factory.setDataSource(ds);
            factory.setManagedTypes(PersistenceManagedTypes.of(ListDefinition.class.getName(), ColumnDefinition.class.getName(),
                    ListEntry.class.getName(), EntryValue.class.getName(), ListAvailability.class.getName(), Tenant.class.getName(),
                    User.class.getName(), Group.class.getName(), AppRole.class.getName(), MappingList.class.getName(),
                    MappingItem.class.getName()));
            factory.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
            factory.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "create-drop"));
            return factory;
        }
        @Bean JpaTransactionManager transactionManager(EntityManagerFactory factory, DataSource ds) {
            var manager = new JpaTransactionManager(factory);
            manager.setDataSource(ds);
            return manager;
        }
        @Bean @Primary EntityManager entityManager(EntityManagerFactory factory) {
            return SharedEntityManagerCreator.createSharedEntityManager(factory);
        }
        @Bean ListDefinitionRepository listDefinitions(EntityManager em) { return new JpaRepositoryFactory(em).getRepository(ListDefinitionRepository.class); }

        @Bean
        ColumnDefinitionRepository columnDefinitions(EntityManager em) {
            return new JpaRepositoryFactory(em).getRepository(ColumnDefinitionRepository.class);
        }

        @Bean ai.octryx.capisco.listmanager.repository.EntryValueRepository entryValues(EntityManager em) {
            return new JpaRepositoryFactory(em).getRepository(ai.octryx.capisco.listmanager.repository.EntryValueRepository.class);
        }
        @Bean ListEntryRepository listEntries(EntityManager em) { return new JpaRepositoryFactory(em).getRepository(ListEntryRepository.class); }
        @Bean TenantRepository tenants(EntityManager em) { return new JpaRepositoryFactory(em).getRepository(TenantRepository.class); }
        @Bean UserRepository users(EntityManager em) { return new JpaRepositoryFactory(em).getRepository(UserRepository.class); }
        @Bean MappingListRepository mappingLists(EntityManager em) { return new JpaRepositoryFactory(em).getRepository(MappingListRepository.class); }
        @Bean TenantContextService tenantContext() {
            return new TenantContextService(null, null) {
                @Override public List<Long> currentGroupIds() { return List.of(); }
                @Override public boolean reachesEveryGroup() { return false; }
            };
        }
        @Bean ListManagementService listManagementService() { return new ListManagementService(); }
        @Bean ListColumnService listColumnService() { return new ListColumnService(); }
    }

    @BeforeAll
    void open() {
        DataSource ds =
                new DriverManagerDataSource(
                        "jdbc:h2:mem:list_values_"
                                + UUID.randomUUID()
                                + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1;NON_KEYWORDS=VALUE",
                        "sa",
                        "");
        context = new AnnotationConfigApplicationContext();
        context.registerBean(DataSource.class, () -> ds);
        context.register(Config.class);
        context.refresh();
        jdbc = new JdbcTemplate(ds);
        tx = new TransactionTemplate(context.getBean(PlatformTransactionManager.class));
        lists = context.getBean(ListManagementService.class);
        tx.executeWithoutResult(s -> {
            EntityManager em = context.getBean(EntityManager.class);
            Tenant tenant = new Tenant("Demo tenant", null);
            tenant.setExternalKey("7");
            em.persist(tenant);
            User anna = new User("anna", "anna@example.invalid", "x");
            em.persist(anna);
            ListDefinition list = new ListDefinition("product_catalog", "Demo", tenant, anna);
            list.setUniqueIdentifier("demo.product_catalog");
            list.setStatus(ListDefinition.ListStatus.ACTIVE);
            em.persist(list);
            em.persist(column(list, anna, "key", null, true, 1));
            em.persist(column(list, anna, "key_type", "^(customer)$", true, 2));
            em.persist(column(list, anna, "level", "^(H|M|L|N)$", true, 3));
            em.persist(column(list, anna, "tags", null, false, 4));
            ColumnDefinition number = column(list, anna, "id", null, true, 0);
            number.setColumnType(ColumnDefinition.ColumnType.INTEGER);
            number.setMappingField("entry_id");
            em.persist(number);
            tenantId = tenant.getId();
            userId = anna.getId();
            listId = list.getId();
        });
    }

    static ColumnDefinition column(ListDefinition list, User by, String name, String regex, boolean required, int order) {
        var c = new ColumnDefinition(list, name, ColumnDefinition.ColumnType.VARCHAR, by);
        c.setValidationRegex(regex);
        c.setIsRequired(required);
        c.setDisplayOrder(order);
        return c;
    }

    @AfterAll
    void close() {
        if (context != null) context.close();
    }

    @BeforeEach
    void signIn() {
        jdbc.update("DELETE FROM listmanager_entry_values");
        jdbc.update("DELETE FROM listmanager_list_entries");
        SecurityContextHolder.getContext()
                .setAuthentication(
                        new UsernamePasswordAuthenticationToken(
                                "anna", "x", List.of(new SimpleGrantedAuthority("ROLE_USER"))));
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    /** column name -> [value row id, value] as stored. */
    Map<String, List<Object>> rows(long entryId) {
        Map<String, List<Object>> out = new TreeMap<>();
        jdbc.query(
                "SELECT cd.column_name, ev.id, ev.value FROM listmanager_entry_values ev JOIN"
                    + " listmanager_column_definitions cd ON cd.id = ev.column_definition_id WHERE"
                    + " ev.entry_id = ?",
                rs -> {
                    out.put(rs.getString(1), List.of(rs.getLong(2), rs.getString(3)));
                },
                entryId);
        return out;
    }

    static Object id(Map<String, List<Object>> rows, String column) { return rows.get(column).get(0); }
    static Object value(Map<String, List<Object>> rows, String column) { return rows.get(column).get(1); }

    LocalDate toDate(long entryId) {
        return jdbc.queryForObject(
                "SELECT to_date FROM listmanager_list_entries WHERE id = ?",
                LocalDate.class,
                entryId);
    }

    /** The edit in List Management sends the whole entry: changed values in place, a cleared one deleted, a new one inserted. */
    @Test
    void theListManagementEditUpdatesInPlaceAndRemovesOnlyWhatWasCleared() {
        var create = new ListEntryDTO();
        create.setListDefinitionId(listId);
        create.setTenantId(tenantId);
        create.setValues(
                Map.of("key", "C-000002", "key_type", "customer", "level", "H", "tags", "manual"));
        ListEntryDTO created = lists.createListEntry(create, userId);
        assertEquals(
                "H", created.getValues().get("level"), "the answer of a create carries its values");
        long entryId = created.getId();
        var before = rows(entryId);

        var edit = new ListEntryDTO();
        edit.setListDefinitionId(listId);
        edit.setTenantId(tenantId);
        edit.setStatus(ListEntry.EntryStatus.ACTIVE);
        edit.setToDate(TODAY.plusDays(10));
        edit.setValues(
                new HashMap<>(
                        Map.of(
                                "key",
                                "C-000002",
                                "key_type",
                                "customer",
                                "level",
                                "M",
                                "tags",
                                "")));
        ListEntryDTO saved = lists.updateListEntry(entryId, edit, userId);

        var after = rows(entryId);
        assertEquals(
                Set.of("id", "key", "key_type", "level"),
                after.keySet(),
                "the cleared tags value is gone; the entry keeps its number");
        assertEquals("M", value(after, "level"));
        assertEquals(id(before, "level"), id(after, "level"));
        assertEquals(id(before, "key"), id(after, "key"));
        assertEquals(
                Map.of("id", String.valueOf(value(after, "id")), "key", "C-000002", "key_type", "customer", "level", "M"),
                saved.getValues(),
                "the answer shows what is stored");
        assertEquals(TODAY.plusDays(10), toDate(entryId));

        edit.setValues(
                Map.of("key", "C-000002", "key_type", "customer", "level", "M", "tags", "again"));
        lists.updateListEntry(entryId, edit, userId);
        var readded = rows(entryId);
        assertEquals("again", value(readded, "tags"));
        assertEquals(id(after, "level"), id(readded, "level"));

        // A refused value changes nothing (the whole edit is rolled back).
        edit.setValues(Map.of("key", "C-000002", "key_type", "customer", "level", "X"));
        assertThrows(RuntimeException.class, () -> lists.updateListEntry(entryId, edit, userId));
        assertEquals(readded, rows(entryId));
    }

    /** The workflow node "List entry", acting for anna in her tenant. */
    ai.octryx.capisco.workflow.service.ListEntryNodeService node(boolean signedIn) {
        TenantContextService acting = new TenantContextService(null, null) {
            @Override public Optional<User> getCurrentUser() {
                return signedIn ? Optional.of(context.getBean(UserRepository.class).findById(userId).orElseThrow()) : Optional.empty();
            }
            @Override public Long resolveTenantId(Long requested) { return requested == null ? tenantId : requested; }
            @Override public List<Long> currentGroupIds() { return List.of(); }
            @Override public boolean reachesEveryGroup() { return false; }
        };
        var audit = new ai.octryx.capisco.audit.service.AuditTrailService(null, null) {
            @Override public void record(String action, String type, String id, String details) { }
        };
        return new ai.octryx.capisco.workflow.service.ListEntryNodeService(lists,
                context.getBean(ListDefinitionRepository.class), acting, audit);
    }

    long active() {
        return jdbc.queryForObject("SELECT count(*) FROM listmanager_list_entries WHERE status = 'ACTIVE'", Long.class);
    }

    @Test
    @DisplayName("List entry node: adds an entry by list identifier, changes it by a column value, ends it")
    void listEntryNode() {
        var node = node(true);
        Map<String, Object> vars = Map.of("customer", "C-17");
        Map<String, Object> flow = Map.of("workflowName", "Onboarding", "workflowVersion", 1);
        Map<String, Object> created = tx.execute(s -> node.execute(Map.of("operation", "create", "list", "demo.product_catalog",
                "values", "key = ${customer}\nkey_type = customer\nlevel = M", "matchColumn", "key", "matchValue", "${customer}"),
                vars, false, flow));
        assertEquals(true, created.get("created"));
        long id = ((Number) created.get("entryId")).longValue();
        assertEquals("C-17", value(rows(id), "key"));

        Map<String, Object> again = tx.execute(s -> node.execute(Map.of("operation", "create", "list", "product_catalog",
                "values", Map.of("level", "H"), "matchColumn", "key", "matchValue", "C-17"), vars, false, flow));
        assertEquals(false, again.get("created"), "the same key changes the active entry instead of adding one");
        assertEquals(id, ((Number) again.get("entryId")).longValue());
        assertEquals("H", value(rows(id), "level"));
        assertEquals(1, active());

        Map<String, Object> dry = tx.execute(s -> node.execute(Map.of("operation", "end", "list", String.valueOf(listId),
                "matchColumn", "key", "matchValue", "C-17"), vars, true, flow));
        assertTrue(String.valueOf(dry.get("wouldDo")).startsWith("end entry " + id), String.valueOf(dry));
        assertEquals(1, active(), "a dry run writes nothing");

        tx.execute(s -> node.execute(Map.of("operation", "end", "list", "demo.product_catalog", "entryId", String.valueOf(id)),
                vars, false, flow));
        assertEquals(0, active());
        assertEquals(TODAY, toDate(id));
    }

    @Test
    @DisplayName("List entry node: refused without a person behind the run, for an unknown list and an invalid value")
    void listEntryNodeRefusals() {
        Map<String, Object> cfg = Map.of("list", "demo.product_catalog", "values", "key = X\nkey_type = customer\nlevel = M");
        assertThrows(org.springframework.security.access.AccessDeniedException.class,
                () -> node(false).execute(cfg, Map.of(), false, Map.of()));
        assertThrows(IllegalArgumentException.class,
                () -> node(true).execute(Map.of("list", "no such list"), Map.of(), false, Map.of()));
        assertThrows(RuntimeException.class, () -> tx.execute(s -> node(true).execute(Map.of("list", "demo.product_catalog",
                "values", "key = X\nkey_type = customer\nlevel = Z"), Map.of(), false, Map.of())), "the column rules apply");
        assertThrows(IllegalArgumentException.class, () -> node(true).execute(Map.of("operation", "update",
                "list", "demo.product_catalog", "matchColumn", "key", "matchValue", "nobody"), Map.of(), false, Map.of()));
    }

    @Test
    @DisplayName("A new entry without an id gets the next number of the list")
    void idIsNumbered() {
        var node = node(true);
        Map<String, Object> cfg = Map.of("list", "demo.product_catalog", "values", "key = A\nkey_type = customer\nlevel = M");
        long first = ((Number) tx.execute(s -> node.execute(cfg, Map.of(), false, Map.of())).get("entryId")).longValue();
        long second = ((Number) tx.execute(s -> node.execute(Map.of("list", "demo.product_catalog",
                "values", "key = B\nkey_type = customer\nlevel = M"), Map.of(), false, Map.of())).get("entryId")).longValue();
        long highest = Long.parseLong(String.valueOf(value(rows(first), "id")));
        assertEquals(String.valueOf(highest + 1), value(rows(second), "id"));
    }
}
