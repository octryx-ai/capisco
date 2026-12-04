import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { usePageQuery } from '../../hooks/usePageData';
import { getBackendUrl, getAuthHeaders } from '../../utils/backend';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { resolveIcon } from '../../utils/AppIcon';
import { serverError } from '../../utils/serverError';
import { sqlFor, datasetFetch } from '../../utils/registeredQuery';

/**
 * Tree widget: builds a hierarchy from a flat result list with a parent
 * reference (idField / parentField) and renders it expandable/collapsible.
 *
 * Data access:
 *  Path 1: properties.queryName -> named page query (preferred)
 *  Path 2: component.dataset + properties.query -> a call of its own, reloaded
 *          on row-selected / appbuilder-filters-changed / appbuilder-data-changed
 *
 * Clicking a node sets the selection and fires 'row-selected'
 * with detail.componentId.
 */

const MAX_RENDER_DEPTH = 50; // a hard bound against malformed hierarchies

const SAMPLE_ROWS = [
  { id: '1', parent: '', label: 'Customer' },
  { id: '2', parent: '1', label: 'Account A-100' },
  { id: '3', parent: '2', label: 'Order 1001' },
  { id: '4', parent: '2', label: 'Order 1002' },
  { id: '5', parent: '1', label: 'Account A-200' }
];

interface TreeNode {
  key: string;
  row: any;
  children: TreeNode[];
}

interface NodeViewProps {
  node: TreeNode;
  depth: number;
  initialDepth: number;
  labelField: string;
  iconField: string;
  selectedKey: string | null;
  onSelect: (node: TreeNode) => void;
}

const NodeView: React.FC<NodeViewProps> = ({ node, depth, initialDepth, labelField, iconField, selectedKey, onSelect }) => {
  const [open, setOpen] = useState(depth < initialDepth);
  const hasChildren = node.children.length > 0;
  const label = labelField ? (labelField.includes('${') ? resolveAll(labelField, node.row) : String(node.row[labelField] ?? '')) : node.key;
  const iconSpec = iconField ? String(node.row[iconField] ?? '') : '';
  const resolved = iconSpec ? resolveIcon(iconSpec) : { Component: null, source: 'none' as const };
  const Icon = resolved.Component;
  const isSelected = selectedKey === node.key;

  if (depth > MAX_RENDER_DEPTH) return null;

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          padding: '3px 6px',
          paddingLeft: `${6 + depth * 14}px`,
          cursor: 'pointer',
          borderRadius: 'var(--apb-radius-sm)',
          backgroundColor: isSelected ? 'var(--cs-accent-soft)' : 'transparent',
          fontSize: '14px',
          color: 'var(--apb-heading, #16181d)'
        }}
        onClick={() => onSelect(node)}
      >
        <span
          onClick={e => {
            e.stopPropagation();
            if (hasChildren) setOpen(o => !o);
          }}
          style={{ width: '14px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
        >
          {hasChildren &&
            (open ? <ChevronDown size={13} style={{ color: 'var(--apb-muted)' }} /> : <ChevronRight size={13} style={{ color: 'var(--apb-muted)' }} />)}
        </span>
        {Icon &&
          (resolved.source === 'lucide' ? (
            <Icon size={14} style={{ color: 'var(--apb-muted)' }} />
          ) : (
            <Icon size={14} style={{ color: 'var(--apb-muted, #656c7a)' }} />
          ))}
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
        {hasChildren && <span style={{ fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>{`(${node.children.length})`}</span>}
      </div>
      {open &&
        node.children.map(child => (
          <NodeView
            key={child.key}
            node={child}
            depth={depth + 1}
            initialDepth={initialDepth}
            labelField={labelField}
            iconField={iconField}
            selectedKey={selectedKey}
            onSelect={onSelect}
          />
        ))}
    </div>
  );
};

export const TreeComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const props = component.properties || {};
  const queryName: string = props.queryName || '';
  const datasetId = component.dataset;
  const ownQuery: string = props.query || '';
  const limit = (() => {
    const n = parseInt(props.dataLimit || '100', 10);
    return Number.isNaN(n) || n <= 0 ? 100 : n;
  })();

  // Path 1
  const pageQuery = usePageQuery(queryName);
  const useNamed = !!queryName && pageQuery.exists;

  // Path 2
  const [ownRows, setOwnRows] = useState<any[]>([]);
  const [ownLoading, setOwnLoading] = useState(false);
  const [ownError, setOwnError] = useState<string | null>(null);
  const lastQueryRef = useRef<string | null>(null);

  const loadOwn = useCallback(
    async (force?: boolean) => {
      if (useNamed) return;
      if (!datasetId || !ownQuery) {
        setOwnRows([]);
        return;
      }
      const listenSource = props.listenTo || 'capiscoSelectedRow';
      const resolved = sqlFor(ownQuery, (window as any)[listenSource] || null);
      if (!force && resolved === lastQueryRef.current) return;
      lastQueryRef.current = resolved;
      try {
        setOwnLoading(true);
        setOwnError(null);
        const resp = await datasetFetch(`${getBackendUrl()}/api/datasets/${datasetId}/query`, {
          method: 'POST',
          headers: { ...getAuthHeaders(true) },
          body: JSON.stringify({ query: resolved, limit }),
          credentials: 'include'
        });
        if (!resp.ok) throw await serverError(resp);
        const result = await resp.json();
        setOwnRows(Array.isArray(result.rows) ? result.rows : []);
      } catch (err) {
        setOwnError(t('widget.tree.loadFailed', { defaultValue: 'The tree data could not be loaded: ' }) + (err instanceof Error ? err.message : String(err)));
        setOwnRows([]);
      } finally {
        setOwnLoading(false);
      }
    },
    [useNamed, datasetId, ownQuery, limit, props.listenTo]
  );

  useEffect(() => {
    loadOwn(true);
  }, [loadOwn]);

  useEffect(() => {
    if (useNamed) return;
    const onRowSelected = (event: Event) => {
      const detail = (event as CustomEvent).detail || {};
      if (detail.componentId && detail.componentId === component.id) return;
      loadOwn(false);
    };
    const hard = () => loadOwn(true);
    document.addEventListener('row-selected', onRowSelected as EventListener);
    document.addEventListener('appbuilder-filters-changed', hard);
    document.addEventListener('appbuilder-data-changed', hard);
    return () => {
      document.removeEventListener('row-selected', onRowSelected as EventListener);
      document.removeEventListener('appbuilder-filters-changed', hard);
      document.removeEventListener('appbuilder-data-changed', hard);
    };
  }, [useNamed, loadOwn, component.id]);

  const rawRows = useNamed ? pageQuery.data : ownRows;
  const loading = useNamed ? pageQuery.loading : ownLoading;
  const error = useNamed ? pageQuery.error : ownError;

  const idField: string = props.idField || 'id';
  const parentField: string = props.parentField || 'parent_id';
  const labelField: string = props.labelField || '';
  const iconField: string = props.iconField || '';
  const rootValue: string = props.rootValue || '';
  const initialDepth = Math.max(0, parseInt(props.initialDepth || '1', 10) || 0);

  const usingSample = rawRows.length === 0 && editMode;
  const effIdField = usingSample ? 'id' : idField;
  const effParentField = usingSample ? 'parent' : parentField;
  const effLabelField = usingSample ? 'label' : labelField;

  // Flat list -> hierarchy. Nodes inside cycles stay unreachable and are
  // deliberately not rendered (no risk of endless recursion).
  const roots = useMemo<TreeNode[]>(() => {
    const base = (usingSample ? SAMPLE_ROWS : rawRows).slice(0, limit);
    const byKey = new Map<string, TreeNode>();
    base.forEach((row, i) => {
      const raw = row[effIdField];
      const key = raw === null || raw === undefined || raw === '' ? `__row_${i}` : String(raw);
      if (!byKey.has(key)) byKey.set(key, { key, row, children: [] });
    });
    const result: TreeNode[] = [];
    byKey.forEach(node => {
      const rawParent = node.row[effParentField];
      const parentKey = rawParent === null || rawParent === undefined ? '' : String(rawParent);
      const isRoot = parentKey === '' || parentKey === node.key || (rootValue !== '' && parentKey === rootValue) || !byKey.has(parentKey);
      if (isRoot) result.push(node);
      else byKey.get(parentKey)!.children.push(node);
    });
    return result;
  }, [rawRows, usingSample, limit, effIdField, effParentField, rootValue]);

  const truncated = rawRows.length > limit;
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const handleSelect = (node: TreeNode) => {
    setSelectedKey(node.key);
    if (editMode) return;
    (window as any).capiscoSelectedRow = node.row;
    (window as any).capiscoSelectedRows = [node.row];
    (window as any).capiscoSelectedRowOwner = component.id;
    document.dispatchEvent(
      new CustomEvent('row-selected', {
        detail: { data: node.row, componentId: component.id }
      })
    );
  };

  const title = resolveI18n(component.content, t);
  const emptyText = resolveI18n(props.emptyText, t) || t('widget.noEntries', { defaultValue: 'No entries' });

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: 'var(--apb-surface, #ffffff)',
        border: '1px solid var(--apb-border, #e8e9ec)',
        borderRadius: 'var(--apb-radius)',
        overflow: 'hidden'
      }}
    >
      {title && (
        <div
          style={{
            fontSize: '14px',
            fontWeight: 600,
            color: 'var(--apb-text, #4a5058)',
            padding: '8px 12px',
            borderBottom: '1px solid var(--apb-border, #e8e9ec)',
            flexShrink: 0
          }}
        >
          {title}
        </div>
      )}
      {error && <div style={{ padding: '8px 12px', fontSize: '12px', color: 'var(--cs-danger-ink)' }}>{error}</div>}
      {loading && !error && (
        <div style={{ padding: '8px 12px', fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>
          {t('widget.loadingData', { defaultValue: 'Loading data...' })}
        </div>
      )}
      {!loading && !error && roots.length === 0 && (
        <div style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--apb-muted, #656c7a)' }}>{emptyText}</div>
      )}
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '6px 4px' }}>
        {roots.map(node => (
          <NodeView
            key={node.key}
            node={node}
            depth={0}
            initialDepth={Math.max(1, initialDepth)}
            labelField={effLabelField}
            iconField={iconField}
            selectedKey={selectedKey}
            onSelect={handleSelect}
          />
        ))}
        {truncated && (
          <div style={{ padding: '6px 10px', fontSize: '11px', color: 'var(--apb-muted, #656c7a)' }}>
            {t('widget.recordsLimited', {
              defaultValue: 'Display limited to {{shown}} records ({{all}} delivered)',
              shown: limit,
              all: rawRows.length
            })}
          </div>
        )}
      </div>
    </div>
  );
};
