package ai.octryx.capisco.privacy;

import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** A PersonalDataMasking with its collaborators in memory: switch, decisions, handed-out masks, one dataset. */
public class MaskingFixture {

    public boolean on = true;
    public String user = "analyst";
    final List<SqlLineage.Classified> decided = new ArrayList<>();
    final Map<String, String> handedOut = new HashMap<>(); // user|mask -> value

    final MaskingKeys keys = new MaskingKeys("fixture-secret-of-some-length", "");

    final AppBuilderPageAccessService access = new AppBuilderPageAccessService(null, null, null, null) {
        @Override public String currentUsername() { return user; }
        @Override public void require(Long id, Permission permission) { }
        @Override public boolean can(Long id, Permission permission) { return false; }
    };

    final MaskingSwitch masking = new MaskingSwitch(null, null, access, null, null, null) {
        @Override public boolean active() { return on; }
        @Override public State state() { return new State(on, false, false, on); }
    };

    final PiiClassifications classifications = new PiiClassifications(null, null) {
        @Override public List<SqlLineage.Classified> of(Collection<Long> ids) {
            return ids.contains(7L) ? decided : List.of();
        }
        @Override public Map<String, MaskType> maskedNames() {
            Map<String, MaskType> m = new HashMap<>();
            for (var c : decided) {
                if (c.type() != null) m.put(SqlLineage.normal(c.column()), c.type());
            }
            return m;
        }
    };

    final MaskedRefStore refs = new MaskedRefStore(null, keys) {
        @Override public void register(String u, Map<String, String> maskToValue) {
            maskToValue.forEach((m, v) -> handedOut.put(u + "|" + m, v));
        }
        @Override public String resolve(String u, String mask) {
            return handedOut.get(u + "|" + mask);
        }
    };

    final DatasetRepository datasets = proxy(DatasetRepository.class, (m, a) -> {
        if (m.equals("findById")) {
            DataSource ds = new DataSource();
            ds.setId(7L);
            Dataset d = new Dataset();
            d.setId((Long) a[0]);
            d.setDataSource(ds);
            return Optional.of(d);
        }
        return null;
    });

    /** The layout of every page the masking looks up (published and working revision alike); null = no page. */
    public String layout;

    public final PersonalDataMasking service = new PersonalDataMasking(masking, classifications, refs, keys, access, datasets,
            proxy(AppBuilderPageRepository.class, (m, a) -> {
                if (!m.equals("findById") || layout == null) return m.equals("findById") ? Optional.empty() : null;
                var page = new ai.octryx.capisco.appbuilder.model.AppBuilderPage();
                page.setId((Long) a[0]);
                page.setActiveVersion(1);
                return Optional.of(page);
            }),
            proxy(AppBuilderPageVersionRepository.class, (m, a) -> {
                if (layout == null) return null;
                var v = new ai.octryx.capisco.appbuilder.model.AppBuilderPageVersion();
                v.setLayoutJson(layout);
                return v;
            }));

    public MaskingFixture decide(String table, String column, MaskType type) {
        decided.add(new SqlLineage.Classified(table, column, type));
        return this;
    }

    @SuppressWarnings("unchecked")
    public static <T> T proxy(Class<T> type, java.util.function.BiFunction<String, Object[], Object> call) {
        return (T) Proxy.newProxyInstance(type.getClassLoader(), new Class[]{type}, (p, m, a) -> {
            if (m.getName().equals("toString")) return type.getSimpleName();
            if (m.getName().equals("hashCode")) return System.identityHashCode(p);
            if (m.getName().equals("equals")) return p == a[0];
            return call.apply(m.getName(), a);
        });
    }
}
