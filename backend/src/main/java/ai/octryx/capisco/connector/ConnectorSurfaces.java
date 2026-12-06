package ai.octryx.capisco.connector;

import ai.octryx.capisco.appbuilder.action.PageAction;
import ai.octryx.capisco.appbuilder.provider.PageDataProvider;
import ai.octryx.capisco.appbuilder.provider.PageProviderContract;
import ai.octryx.capisco.appbuilder.provider.PageProviderException;
import ai.octryx.capisco.connector.ConnectorContract.*;
import ai.octryx.capisco.connector.ConnectorRegistry.Bound;
import ai.octryx.capisco.i18n.LabelTexts;
import ai.octryx.capisco.moduleapi.connector.ColumnType;
import ai.octryx.capisco.moduleapi.connector.Connector;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.moduleapi.connector.ConnectorOperation;
import org.springframework.http.HttpStatus;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/** Bound connector operations as Builder data providers (READ) and page actions (WRITE). */
final class ConnectorSurfaces {

    private ConnectorSurfaces() {
    }

    /** The labels stay English text or keys; PageProviderService/PageActionService resolve them. */
    static String rawLabel(Bound b) {
        var t = b.target().config();
        return ConnectorTargets.orRef(t.label(), t.targetRef()) + " – " + b.operation().label();
    }

    static ConnectorContract.Catalogue catalogue(Collection<Connector> connectors, ConnectorTargets.Snapshot s,
                                                 LabelTexts texts, ConnectorPolicy policy) {
        String language = LabelTexts.language();
        var cs = connectors.stream().map(c -> new ConnectorView(c.id(), texts.resolve(c.label(), language),
                c.authModes().stream().sorted().toList(),
                c.fixedOperations().stream().map(f -> new FixedOperationView(f.id(), f.kind(),
                        texts.resolve(f.label(), language))).toList())).toList();
        var targets = s.targets().stream().map(t -> new TargetView(t.targetRef(), t.connector(), texts.resolve(t.label(), language),
                t.environment(), t.authMode(), t.readRoles(), t.writeRoles(), t.problem(), t.source(), t.serviceConnection(),
                t.active())).toList();
        var ops = s.operations().values().stream().map(b -> new OperationView(b.id(), b.target().targetRef(), b.operation().kind(),
                label(b, texts, language), texts.resolve(b.operation().description(), language),
                b.operation().params().stream().map(p -> new PageProviderContract.ParamView(p.name(),
                        p.options() == null ? "string" : "enum", p.required(), texts.resolve(p.label(), language), p.options())).toList(),
                b.operation().columns().stream().map(c -> new PageProviderContract.ColumnView(c.name(),
                        c.type() == ColumnType.bool ? "boolean" : c.type().name(), texts.resolve(c.label(), language))).toList()))
                .toList();
        return new ConnectorContract.Catalogue(cs, targets, ops, policy.view());
    }

    /** "<target> – <operation>", each part in the reader's language. */
    private static String label(Bound b, LabelTexts texts, String language) {
        var t = b.target().config();
        return texts.resolve(ConnectorTargets.orRef(t.label(), t.targetRef()), language) + " – "
                + texts.resolve(b.operation().label(), language);
    }

    static List<PageProviderContract.Column> columns(ConnectorOperation op) {
        return op.columns().stream().map(c -> new PageProviderContract.Column(c.name(),
                PageProviderContract.ColumnType.valueOf(c.type().name()), c.label())).toList();
    }

    static List<PageProviderContract.Param> params(ConnectorOperation op) {
        return op.params().stream().map(p -> new PageProviderContract.Param(p.name(), p.required(), p.label(), p.options(),
                p.maxLength())).toList();
    }

    static final class ProviderSurface implements PageDataProvider {
        private final ConnectorRegistry registry;
        private final String id;
        private final Bound b;

        ProviderSurface(ConnectorRegistry registry, String id, Bound b) {
            this.registry = registry;
            this.id = id;
            this.b = b;
        }

        @Override public String id() { return id; }
        @Override public String label() { return rawLabel(b); }
        @Override public String description() { return b.operation().description(); }
        @Override public List<PageProviderContract.Column> columns() { return ConnectorSurfaces.columns(b.operation()); }
        @Override public List<PageProviderContract.Param> params() { return ConnectorSurfaces.params(b.operation()); }
        @Override public Optional<String> unavailableReason() { return Optional.empty(); }
        @Override public long minRefreshMs() { return 10000; }
        @Override public Set<String> pinnedParams() { return b.operation().pinnedParams(); }

        @Override
        public PageProviderContract.Rows read(Map<String, String> params, int limit) {
            try {
                var rows = registry.read(b.id(), params, limit, "page");
                return new PageProviderContract.Rows(rows.rows(), rows.hasMore(), rows.description());
            } catch (ConnectorException e) {
                throw new PageProviderException(HttpStatus.valueOf(e.status()), "pageProvider.connector." + e.code(), e.getMessage());
            }
        }
    }

    static final class ActionSurface implements PageAction {
        private final ConnectorRegistry registry;
        private final String id;
        private final Bound b;

        ActionSurface(ConnectorRegistry registry, String id, Bound b) {
            this.registry = registry;
            this.id = id;
            this.b = b;
        }

        @Override public String id() { return id; }
        @Override public String label() { return rawLabel(b); }
        @Override public List<PageProviderContract.Param> params() { return ConnectorSurfaces.params(b.operation()); }

        @Override
        public Map<String, Object> execute(Map<String, String> params) {
            return execute(params, null);
        }

        @Override
        public Map<String, Object> execute(Map<String, String> params, Long pageId) {
            try {
                return registry.write(b.id(), params, pageId == null ? "page" : "page:" + pageId);
            } catch (ConnectorException e) {
                throw new PageProviderException(HttpStatus.valueOf(e.status()), "pageAction.connector." + e.code(), e.getMessage());
            }
        }
    }
}
