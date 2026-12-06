import React from 'react';
import type { TFunc } from '../../../utils/translateFunction';
import type { VizTheme } from '../../viz/theme';
import { resolveI18n } from '../../utils/textResolve';
import { followInWindow } from '../../utils/pageWindow';
import { showToast } from '../../utils/toast';
import { CountryValue } from '../../components/country/CountryValue';
import type { GraphNode } from './graphModel';
import { parseFieldList, tooltipRows } from './graphVisuals';
import { GraphNodeCard, NodeCardAction } from './GraphNodeCard';
import { actionsFor, nodeActionRow, parseNodeActions } from './graphNodeActions';
import { GraphNodeWorkflowAction } from './GraphNodeWorkflowAction';

interface GraphNodeCardHostProps {
  node: GraphNode;
  theme: VizTheme;
  t: TFunc;
  typeLabel: (group?: string) => string;
  badgeValue: string;
  badgeKind: string;
  detailTips: ReturnType<typeof parseFieldList>;
  nodeTips: ReturnType<typeof parseFieldList>;
  nodeActions: ReturnType<typeof parseNodeActions>;
  navigate: (href: string) => void;
  tbPosition: string;
  setIsolateId: (id: string) => void;
  setHiddenNodes: React.Dispatch<React.SetStateAction<string[]>>;
  setCardId: (id: string) => void;
}

/** The card of a clicked node: its detail rows and the configured actions (page links, isolate, hide, copy). */
export function GraphNodeCardHost({
  node,
  theme,
  t,
  typeLabel,
  badgeValue,
  badgeKind,
  detailTips,
  nodeTips,
  nodeActions,
  navigate,
  tbPosition,
  setIsolateId,
  setHiddenNodes,
  setCardId
}: GraphNodeCardHostProps) {
  const copyValue = (value: string) => {
    const done = () => showToast(t('widget.graph.copied', { defaultValue: 'Copied' }), 'success', 1500);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) void navigator.clipboard.writeText(value).then(done, () => undefined);
  };
  const title = node.attrs?.title || node.label;
  const type = typeLabel(node.group);
  const label = (text: string) => resolveI18n(text, t);
  const rows = tooltipRows(detailTips.length ? detailTips : nodeTips, node.data, node.side, label);
  const row = nodeActionRow(node);
  const actions: NodeCardAction[] = actionsFor(nodeActions, node).map((a, i) => ({
    key: `${a.kind}-${i}`,
    icon: a.icon || a.kind,
    ...(a.kind === 'link' ? { href: a.href } : {}),
    ...(a.kind === 'workflow'
      ? {
          element: (
            <GraphNodeWorkflowAction
              id={`graph-node-${node.id}-workflow-${i}`}
              label={label(a.label)}
              icon={a.icon}
              workflow={a.workflow!}
              refreshQueries={a.refreshQueries}
              row={row}
            />
          )
        }
      : {}),
    label: a.label
      ? label(a.label)
      : a.kind === 'isolate'
        ? t('widget.graph.actionIsolate', { defaultValue: 'Only its neighbourhood' })
        : a.kind === 'hide'
          ? t('widget.graph.actionHide', { defaultValue: 'Hide' })
          : t('widget.graph.copyValue', { defaultValue: 'Copy' }),
    onClick: () => {
      if (a.kind === 'link' && a.href) {
        if (!followInWindow(a.link, a.href, title)) navigate(a.href);
      } else if (a.kind === 'isolate') setIsolateId(node.id);
      else if (a.kind === 'hide') {
        setHiddenNodes(prev => (prev.includes(node.id) ? prev : [...prev, node.id]));
        setCardId('');
      } else if (a.kind === 'copy') copyValue(String(node.data?.[a.field!] ?? ''));
    }
  }));
  return (
    <GraphNodeCard
      theme={theme}
      title={title}
      sub={type === title ? undefined : type}
      rows={rows}
      actions={actions}
      badge={badgeValue ? badgeKind === 'flag' ? <CountryValue value={badgeValue} showCode={false} /> : <span>{badgeValue}</span> : undefined}
      corner={tbPosition === 'top-left' ? 'bottom-left' : 'top-left'}
      onCopy={copyValue}
      onClose={() => setCardId('')}
    />
  );
}
