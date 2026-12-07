import React from 'react';
import DataQueryNodePanel from './DataQueryNodePanel';
import KeyValueNodePanel from './KeyValueNodePanel';
import QueueNodePanel from './QueueNodePanel';
import HttpRequestNodePanel from './HttpRequestNodePanel';
import { applyNewNodeDefaults } from '../newNodeDefaults';

const PANELS = {
  dataQueryNode: DataQueryNodePanel,
  keyValueNode: KeyValueNodePanel,
  queueNode: QueueNodePanel,
  httpRequestNode: HttpRequestNodePanel,
};

/** The defaults a new node of the type starts with, as the canvas gives them. */
export const defaultsOf = type => {
  const node = { id: 'nested', type, data: {} };
  applyNewNodeDefaults(node, type, { entryPoint: 'start', setActiveTab: () => {} });
  return node.data.configuration || {};
};

/**
 * The settings of a node another node runs (the cleanup of a Cleanup node, the page loader of a Batch node), shown with
 * that node's own inspector panel instead of raw JSON. Changes go to the nested configuration only.
 */
export default function NestedNodeSettings({ ctx, type, configuration, onChange }) {
  const Panel = PANELS[type];
  if (!Panel) return null;
  const nested = {
    id: `${ctx.selectedNode.id}--${type}`,
    type,
    data: { label: type, configuration: configuration || {} },
  };
  const nestedCtx = new Proxy(ctx, {
    get(target, key) {
      if (key === 'selectedNode') return nested;
      if (key === 'handleNodeChange') return (_id, patch) => onChange({ ...(configuration || {}), ...(patch.configuration || {}) });
      return target[key];
    },
  });
  return (
    <div className="pl-3 border-l-2 space-y-3" style={{ borderColor: 'var(--apb-border)' }}>
      <Panel ctx={nestedCtx} />
    </div>
  );
}

export const NESTED_TYPES = Object.keys(PANELS);
