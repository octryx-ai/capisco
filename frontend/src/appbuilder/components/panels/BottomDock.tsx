import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Database,
  Activity,
  Terminal,
  ChevronDown,
  ChevronUp,
  Search,
  AlertTriangle,
  Info,
  CheckCircle2,
  ExternalLink
} from 'lucide-react';
import { useAppBuilderStore } from '../../store';
import { DebugConsole } from './DebugConsole';
import { QueryPanel } from './QueryPanel';
import { checkStatic } from '../../utils/pageCheckStatic';
import { findingText } from '../../utils/findingText';
import { analyzePageLineage } from '../../utils/lineageAnalyzer';
import './BottomDock.css';

export type BottomDockTab = 'queries' | 'state' | 'problems' | 'console';

export interface BottomDockProps {
  activeTab: BottomDockTab | null;
  onSelectTab: (tab: BottomDockTab | null) => void;
  debugErrorCount?: number;
  showQueriesTab?: boolean;
  onJumpToComponent?: (componentId: string) => void;
}

interface DiagnosticItem {
  key: string;
  severity: 'error' | 'hint';
  rule: string;
  message: string;
  componentId?: string;
  componentType?: string;
}

const safeJson = (value: unknown): string => {
  try {
    return JSON.stringify(value ?? {}, null, 2);
  } catch {
    return String(value);
  }
};

/*
 * Unified Bottom IDE Dock (IDE-style):
 * Combines Queries, Live State Browser, Real-time Static Problems Diagnostics,
 * and Debug Console into a single collapsible, drag-resizable bottom drawer.
 */
export const BottomDock: React.FC<BottomDockProps> = ({
  activeTab,
  onSelectTab,
  debugErrorCount = 0,
  showQueriesTab = true,
  onJumpToComponent
}) => {
  const { t } = useTranslation();
  const [height, setHeight] = useState(250);
  const [dragging, setDragging] = useState(false);
  const [stateFilter, setStateFilter] = useState('');
  const [problemFilter, setProblemFilter] = useState<'all' | 'error' | 'hint'>('all');
  const [, setTick] = useState(0);

  const selectedContainerId = useAppBuilderStore((s) => s.selectedContainerId);
  const selectedComponents = useAppBuilderStore((s) => s.selectedComponents);
  const containers = useAppBuilderStore((s) => s.containers);
  const settings = useAppBuilderStore((s) => s.settings);
  const buildLayoutJson = useAppBuilderStore((s) => s.buildLayoutJson);
  const pageQueries = useAppBuilderStore((s: any) => s.pageQueries ?? {});
  const getQueryState = useAppBuilderStore((s: any) => s.getQueryState);
  const datasets = useAppBuilderStore((s) => s.datasets);

  useEffect(() => {
    if (activeTab !== 'state') return undefined;
    const refresh = () => setTick((n) => n + 1);
    const events = ['appbuilder-filters-changed', 'appbuilder-filters-reset', 'appbuilder-debug-log'];
    events.forEach((ev) => document.addEventListener(ev, refresh));
    const timer = setInterval(refresh, 1500);
    return () => {
      events.forEach((ev) => document.removeEventListener(ev, refresh));
      clearInterval(timer);
    };
  }, [activeTab]);

  // Live Pre-Flight Static & Lineage Diagnostics
  const diagnostics = useMemo<DiagnosticItem[]>(() => {
    try {
      const parsed = JSON.parse(buildLayoutJson());
      const items: DiagnosticItem[] = [];
      const seen = new Set<string>();

      // 1. Official Capisco static analyzer rules (pageCheckStatic.ts)
      const staticFindings = checkStatic(parsed, {});
      staticFindings.forEach((f) => {
        if (seen.has(f.key)) return;
        seen.add(f.key);
        items.push({
          key: f.key,
          severity: f.severity,
          rule: f.rule,
          message: findingText(t, f, `${f.rule}${f.componentId ? ` (${f.componentId})` : ''}`),
          componentId: f.componentId,
          componentType: f.componentType
        });
      });

      // 2. Lineage broken refs & unused queries
      const lineage = analyzePageLineage(parsed);
      lineage.nodes.forEach((node) => {
        if (node.health === 'broken' && node.kind === 'query') {
          const key = `lineage:missing:${node.queryName}`;
          if (!seen.has(key)) {
            seen.add(key);
            items.push({
              key,
              severity: 'error',
              rule: 'missingQueryRef',
              message: t('diagnostics.missingQueryRef', {
                defaultValue: 'Query "{{name}}" is referenced by a widget but not defined on this page.',
                name: node.label
              })
            });
          }
        } else if (node.health === 'unused' && node.kind === 'query') {
          const key = `lineage:unused:${node.queryName}`;
          if (!seen.has(key)) {
            seen.add(key);
            items.push({
              key,
              severity: 'hint',
              rule: 'unusedQuery',
              message: t('diagnostics.unusedQuery', {
                defaultValue: 'Query "{{name}}" is defined but not bound to any widget.',
                name: node.label
              })
            });
          }
        }
      });

      // 3. Duplicate component IDs
      const seenIds = new Set<string>();
      containers.forEach((c) => {
        c.components.forEach((comp) => {
          if (seenIds.has(comp.id)) {
            items.push({
              key: `dup:${comp.id}`,
              severity: 'error',
              rule: 'duplicateComponentId',
              message: t('diagnostics.duplicateId', {
                defaultValue: 'Duplicate widget ID "#{{id}}" will break bindings and selection.',
                id: comp.id
              }),
              componentId: comp.id,
              componentType: comp.type
            });
          }
          seenIds.add(comp.id);
        });
      });

      return items;
    } catch {
      return [];
    }
  }, [buildLayoutJson, containers, settings, pageQueries, t]);

  const diagErrors = diagnostics.filter((d) => d.severity === 'error').length;
  const diagHints = diagnostics.filter((d) => d.severity === 'hint').length;
  const visibleDiagnostics = diagnostics.filter((d) => problemFilter === 'all' || d.severity === problemFilter);

  const onMouseMove = useCallback((event: MouseEvent) => {
    const next = Math.min(Math.max(window.innerHeight - event.clientY, 160), 520);
    setHeight(next);
  }, []);

  const onMouseUp = useCallback(() => { setDragging(false); }, []);

  useEffect(() => {
    if (!dragging) return undefined;
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [dragging, onMouseMove, onMouseUp]);

  const toggleTab = (tab: BottomDockTab) => {
    onSelectTab(activeTab === tab ? null : tab);
  };

  const pageParams = typeof window !== 'undefined' ? ((window as any).appBuilderPageParams || {}) : {};
  const pageFilters = typeof window !== 'undefined' ? ((window as any).appBuilderPageFilters || {}) : {};
  const querySummary = Object.fromEntries(
    Object.keys(pageQueries).map((name) => {
      const qs: any = typeof getQueryState === 'function' ? getQueryState(name) : {};
      return [name, { status: qs?.error ? 'error' : qs?.isLoading ? 'loading' : 'ok', rows: qs?.rowCount ?? 0, durationMs: qs?.durationMs ?? null }];
    })
  );

  const stateCards = [
    { key: 'params', title: t('dock.pageParams', { defaultValue: 'Page Parameters' }), data: pageParams },
    { key: 'filters', title: t('dock.activeFilters', { defaultValue: 'Active Filters' }), data: pageFilters },
    {
      key: 'selection',
      title: t('dock.selection', { defaultValue: 'Selection Context' }),
      data: { selectedContainerId, selectedComponents }
    },
    { key: 'queries', title: t('dock.pageQueries', { defaultValue: 'Page Queries' }), data: querySummary }
  ].filter((card) => {
    const q = stateFilter.trim().toLowerCase();
    if (!q) return true;
    return card.title.toLowerCase().includes(q) || safeJson(card.data).toLowerCase().includes(q);
  });

  const isOpen = activeTab !== null;

  return (
    <div
      className="ab-dock"
      data-open={isOpen ? 'true' : 'false'}
      style={{ height: isOpen ? height : 34 }}
    >
      {isOpen && (
        <div
          className="ab-dock-resize"
          data-active={dragging || undefined}
          onMouseDown={(e) => { e.preventDefault(); setDragging(true); }}
          role="separator"
          aria-orientation="horizontal"
          aria-label={t('queryPanel.resize', { defaultValue: 'Resize bottom dock' })}
        />
      )}

      <div className="ab-dock-bar">
        <div className="ab-dock-tabs" role="tablist" aria-label={t('dock.title', { defaultValue: 'Studio bottom dock' })}>
          {showQueriesTab && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'queries'}
              className="ab-dock-tab"
              data-active={activeTab === 'queries' || undefined}
              onClick={() => toggleTab('queries')}
            >
              <Database size={13} />
              <span>{t('queryPanel.title', { defaultValue: 'Queries' })}</span>
              {datasets.length > 0 && (
                <span style={{ fontSize: '11px', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', opacity: 0.75 }}>
                  {datasets.length}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'state'}
            className="ab-dock-tab"
            data-active={activeTab === 'state' || undefined}
            onClick={() => toggleTab('state')}
          >
            <Activity size={13} />
            <span>{t('dock.liveState', { defaultValue: 'Live State' })}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'problems'}
            className="ab-dock-tab"
            data-active={activeTab === 'problems' || undefined}
            onClick={() => toggleTab('problems')}
          >
            <AlertTriangle size={13} />
            <span>{t('dock.problems', { defaultValue: 'Problems' })}</span>
            {diagErrors > 0 && <span className="ab-dock-err">{diagErrors}</span>}
            {diagHints > 0 && <span className="ab-dock-warn">{diagHints}</span>}
            {diagErrors === 0 && diagHints === 0 && (
              <CheckCircle2 size={12} style={{ color: 'var(--cs-ok)' }} />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'console'}
            className="ab-dock-tab"
            data-active={activeTab === 'console' || undefined}
            onClick={() => toggleTab('console')}
          >
            <Terminal size={13} />
            <span>{t('dock.console', { defaultValue: 'Console' })}</span>
            {debugErrorCount > 0 && (
              <span className="ab-dock-err">{debugErrorCount > 99 ? '99+' : debugErrorCount}</span>
            )}
          </button>
        </div>

        <button
          type="button"
          className="ab-btn ab-btn-icon"
          style={{ width: 24, height: 24, border: 0, background: 'transparent' }}
          onClick={() => onSelectTab(isOpen ? null : 'problems')}
          aria-label={isOpen ? t('queryPanel.collapse', { defaultValue: 'Collapse dock' }) : t('queryPanel.expand', { defaultValue: 'Expand dock' })}
        >
          {isOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
      </div>

      {isOpen && (
        <div className="ab-dock-body">
          {activeTab === 'queries' && (
            datasets.length > 0 ? (
              <QueryPanel />
            ) : (
              <div style={{ padding: 16, fontSize: '12px', color: 'var(--apb-muted)', textAlign: 'center' }}>
                {t('dock.noDatasets', { defaultValue: 'No datasets loaded on this page. Use Data & Queries in the left rail to add named page queries.' })}
              </div>
            )
          )}

          {activeTab === 'state' && (
            <div className="ab-state-wrap">
              <div className="ab-state-toolbar">
                <div style={{ position: 'relative', width: 280 }}>
                  <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--apb-muted)' }} />
                  <input
                    type="text"
                    className="ab-input"
                    style={{ height: 28, paddingLeft: 28, fontSize: '12px' }}
                    value={stateFilter}
                    onChange={(e) => setStateFilter(e.target.value)}
                    placeholder={t('dock.filterState', { defaultValue: 'Filter live state keys or values…' })}
                  />
                </div>
              </div>
              <div className="ab-state-grid">
                {stateCards.map((card) => (
                  <div key={card.key} className="ab-state-card">
                    <div className="ab-state-card-head">
                      <span>{card.title}</span>
                    </div>
                    <pre className="ab-state-pre">{safeJson(card.data)}</pre>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'problems' && (
            <div className="ab-prob-wrap">
              <div className="ab-prob-bar">
                <div className="ab-seg" role="group" aria-label="Filter diagnostics">
                  {([
                    { id: 'all', label: `All (${diagnostics.length})` },
                    { id: 'error', label: `Errors (${diagErrors})` },
                    { id: 'hint', label: `Hints (${diagHints})` }
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      className="ab-seg-btn ab-seg-btn-xs"
                      data-active={problemFilter === opt.id || undefined}
                      onClick={() => setProblemFilter(opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {visibleDiagnostics.length === 0 ? (
                <div className="ab-prob-empty">
                  <CheckCircle2 size={15} style={{ color: 'var(--cs-ok)' }} />
                  <span>{t('dock.noProblems', { defaultValue: 'No static or lineage issues detected on this page.' })}</span>
                </div>
              ) : (
                <div className="ab-prob-list">
                  {visibleDiagnostics.map((item) => (
                    <div key={item.key} className="ab-prob-row" data-severity={item.severity}>
                      <span className="ab-prob-icon">
                        {item.severity === 'error' ? <AlertTriangle size={13} /> : <Info size={13} />}
                      </span>
                      <span className="ab-prob-rule">{item.rule}</span>
                      <span className="ab-prob-msg">{item.message}</span>
                      {item.componentId && onJumpToComponent && (
                        <button
                          type="button"
                          className="ab-crumb-act"
                          onClick={() => onJumpToComponent(item.componentId!)}
                        >
                          <ExternalLink size={11} />
                          <span>#{item.componentId}</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'console' && (
            <DebugConsole onClose={() => onSelectTab(null)} />
          )}
        </div>
      )}
    </div>
  );
};

export default BottomDock;
