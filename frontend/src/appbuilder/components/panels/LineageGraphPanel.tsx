import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Database,
  SlidersHorizontal,
  Box,
  Zap,
  AlertTriangle,
  Search,
  ExternalLink,
  GitBranch
} from 'lucide-react';
import { useAppBuilderStore } from '../../store';
import { analyzePageLineage, LineageColumn, LineageNode } from '../../utils/lineageAnalyzer';
import type { TFunc } from '../../../utils/translateFunction';

interface LineageGraphPanelProps {
  onInspectNode: (node: LineageNode) => void;
  initialFocusId?: string | null;
}

const COLUMNS: Array<{ key: LineageColumn; title: string; x: number }> = [
  { key: 'input', title: 'Inputs (Params & Filters)', x: 24 },
  { key: 'query', title: 'Queries & Datasets', x: 304 },
  { key: 'widget', title: 'Widgets', x: 584 },
  { key: 'action', title: 'Events & Actions', x: 864 }
];

// Literal keys so the i18n seed check can follow them.
const columnTitleOf = (t: TFunc, key: LineageColumn) => {
  switch (key) {
    case 'input': return t('lineage.colInputs', { defaultValue: 'Inputs (parameters & filters)' });
    case 'query': return t('lineage.colQueries', { defaultValue: 'Queries & datasets' });
    case 'widget': return t('lineage.colWidgets', { defaultValue: 'Widgets' });
    default: return t('lineage.colActions', { defaultValue: 'Events & actions' });
  }
};

const CARD_W = 224;
const CARD_H = 56;
const CARD_GAP = 14;
const HEADER_Y = 46;

/*
 * Interactive Data & Event Lineage Graph:
 * Visualizes Inputs -> Queries & Datasets -> Widgets -> Events & Actions
 * with live SVG Bezier data paths, upstream/downstream path highlighting,
 * broken reference detection, unused query flags, and 1-click jump to Studio.
 */
export const LineageGraphPanel: React.FC<LineageGraphPanelProps> = ({
  onInspectNode,
  initialFocusId = null
}) => {
  const { t } = useTranslation();
  const columnTitle = (key: LineageColumn) => columnTitleOf(t, key);
  const buildLayoutJson = useAppBuilderStore((s) => s.buildLayoutJson);
  const containers = useAppBuilderStore((s) => s.containers);
  const settings = useAppBuilderStore((s) => s.settings);
  const pageQueries = useAppBuilderStore((s: any) => s.pageQueries ?? {});

  const [selectedId, setSelectedId] = useState<string | null>(initialFocusId);
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [search, setSearch] = useState('');

  const graph = useMemo(() => {
    try {
      const parsed = JSON.parse(buildLayoutJson());
      return analyzePageLineage(parsed);
    } catch {
      return analyzePageLineage({ containers, settings });
    }
  }, [buildLayoutJson, containers, settings, pageQueries]);

  // Compute full upstream + downstream connected set for the selected node
  const highlightedIds = useMemo(() => {
    if (!selectedId) return null;
    const connected = new Set<string>([selectedId]);
    // Upstream BFS
    const upQueue = [selectedId];
    while (upQueue.length > 0) {
      const cur = upQueue.shift()!;
      graph.edges.forEach((e) => {
        if (e.to === cur && !connected.has(e.from)) {
          connected.add(e.from);
          upQueue.push(e.from);
        }
      });
    }
    // Downstream BFS
    const downQueue = [selectedId];
    while (downQueue.length > 0) {
      const cur = downQueue.shift()!;
      graph.edges.forEach((e) => {
        if (e.from === cur && !connected.has(e.to)) {
          connected.add(e.to);
          downQueue.push(e.to);
        }
      });
    }
    return connected;
  }, [selectedId, graph.edges]);

  const filteredNodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return graph.nodes.filter((n) => {
      if (issuesOnly && n.health === 'ok') return false;
      if (q && !`${n.label} ${n.subtitle || ''} ${n.kind}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [graph.nodes, issuesOnly, search]);

  // Deterministic coordinates for crisp, flicker-free SVG Bezier routing
  const layout = useMemo(() => {
    const positions = new Map<string, { x: number; y: number; node: LineageNode }>();
    const counts: Record<LineageColumn, number> = { input: 0, query: 0, widget: 0, action: 0 };

    filteredNodes.forEach((node) => {
      const colMeta = COLUMNS.find((c) => c.key === node.column)!;
      const idx = counts[node.column]++;
      positions.set(node.id, {
        x: colMeta.x,
        y: HEADER_Y + idx * (CARD_H + CARD_GAP),
        node
      });
    });

    const maxRows = Math.max(1, ...Object.values(counts));
    const width = 1120;
    const height = Math.max(360, HEADER_Y + maxRows * (CARD_H + CARD_GAP) + 32);
    return { positions, width, height };
  }, [filteredNodes]);

  const visibleEdges = useMemo(
    () => graph.edges.filter((e) => layout.positions.has(e.from) && layout.positions.has(e.to)),
    [graph.edges, layout.positions]
  );

  const selectedNode = selectedId ? graph.nodes.find((n) => n.id === selectedId) || null : null;

  const iconFor = (node: LineageNode) => {
    if (node.column === 'input') return <SlidersHorizontal size={13} />;
    if (node.column === 'query') return <Database size={13} />;
    if (node.column === 'action') return <Zap size={13} />;
    return <Box size={13} />;
  };

  return (
    <div className="ab-lineage-wrap">
      <div className="ab-lineage-bar">
        <div className="ab-lineage-bar-left">
          <span className="ab-lineage-heading">
            <GitBranch size={14} />
            <span>{t('lineage.title', { defaultValue: 'Data & Event Lineage' })}</span>
          </span>
          <span className="ab-tree-pill">{graph.summary.inputs} inputs</span>
          <span className="ab-tree-pill">{graph.summary.queries} queries</span>
          <span className="ab-tree-pill">{graph.summary.widgets} widgets</span>
          <span className="ab-tree-pill">{graph.summary.actions} actions</span>
          {graph.summary.brokenRefs > 0 && (
            <span className="ab-lineage-pill" data-tone="danger">
              <AlertTriangle size={11} />
              <span>{graph.summary.brokenRefs} broken</span>
            </span>
          )}
          {graph.summary.unusedQueries > 0 && (
            <span className="ab-lineage-pill" data-tone="warn">
              <span>{graph.summary.unusedQueries} unused</span>
            </span>
          )}
        </div>

        <div className="ab-lineage-bar-right">
          <div className="ab-bind-search">
            <Search size={11} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('lineage.filterNodes', { defaultValue: 'Filter nodes…' })}
            />
          </div>
          <button
            type="button"
            className="ab-btn"
            style={{ height: 24, fontSize: '12px' }}
            data-active={issuesOnly || undefined}
            onClick={() => setIssuesOnly((v) => !v)}
          >
            {t('lineage.issuesOnly', { defaultValue: 'Issues only' })}
          </button>
          {selectedNode && (selectedNode.componentId || selectedNode.containerId || selectedNode.queryName) && (
            <button
              type="button"
              className="ab-btn ab-btn-primary"
              style={{ height: 24, fontSize: '12px' }}
              onClick={() => onInspectNode(selectedNode)}
            >
              <ExternalLink size={12} />
              <span>{t('lineage.inspectInStudio', { defaultValue: 'Inspect in Studio' })}</span>
            </button>
          )}
        </div>
      </div>

      <div className="ab-lineage-stage" onClick={() => setSelectedId(null)}>
        <div
          className="ab-lineage-canvas"
          style={{ width: layout.width, height: layout.height }}
        >
          {/* Column headers */}
          {COLUMNS.map((col) => (
            <div key={col.key} className="ab-lineage-col-head" style={{ left: col.x, width: CARD_W }}>
              {columnTitle(col.key)}
            </div>
          ))}

          {/* SVG Bezier data/event flow edges */}
          <svg
            className="ab-lineage-svg"
            width={layout.width}
            height={layout.height}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
          >
            {visibleEdges.map((edge) => {
              const fromPos = layout.positions.get(edge.from)!;
              const toPos = layout.positions.get(edge.to)!;
              const x1 = fromPos.x + CARD_W;
              const y1 = fromPos.y + CARD_H / 2;
              const x2 = toPos.x;
              const y2 = toPos.y + CARD_H / 2;
              const dx = Math.max(40, (x2 - x1) * 0.45);
              const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
              const isHighlighted = !highlightedIds || (highlightedIds.has(edge.from) && highlightedIds.has(edge.to));
              return (
                <path
                  key={edge.id}
                  d={d}
                  className="ab-lineage-edge"
                  data-broken={edge.broken || undefined}
                  data-active={highlightedIds && isHighlighted ? 'true' : undefined}
                  data-dimmed={highlightedIds && !isHighlighted ? 'true' : undefined}
                />
              );
            })}
          </svg>

          {/* Interactive nodes */}
          {Array.from(layout.positions.values()).map(({ x, y, node }) => {
            const isSelected = selectedId === node.id;
            const isDimmed = Boolean(highlightedIds && !highlightedIds.has(node.id));
            return (
              <button
                key={node.id}
                type="button"
                className="ab-lineage-node"
                data-column={node.column}
                data-health={node.health}
                data-selected={isSelected || undefined}
                data-dimmed={isDimmed || undefined}
                style={{ left: x, top: y, width: CARD_W, height: CARD_H }}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedId((prev) => (prev === node.id ? null : node.id));
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onInspectNode(node);
                }}
              >
                <span className="ab-lineage-node-icon">{iconFor(node)}</span>
                <span className="ab-lineage-node-copy">
                  <span className="ab-lineage-node-label">{node.label}</span>
                  {node.subtitle && <span className="ab-lineage-node-sub">{node.subtitle}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default LineageGraphPanel;
