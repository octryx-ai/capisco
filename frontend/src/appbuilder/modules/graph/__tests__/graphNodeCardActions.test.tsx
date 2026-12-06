import React from 'react';
import { render, screen } from '@testing-library/react';
import { actionsFor, nodeActionRow, parseNodeActions } from '../graphNodeActions';
import { nodeWorkflowTrigger } from '../GraphNodeWorkflowAction';
import { GraphNodeCard } from '../GraphNodeCard';
import { formatValue, tooltipRows } from '../graphVisuals';
import type { GraphNode } from '../graphModel';
import { getVizTheme } from '../../../viz/theme';

const target: GraphNode = { id: 'P-7', label: 'Desk lamp', group: 'product', degree: 1, side: 'target', data: { source: 'M-1', target: 'P-7', revenue: 12125.85 } };

describe('node card actions', () => {
  it('a link reads the node id, whichever side of the edge row the node stood on', () => {
    const actions = parseNodeActions([{ label: 'Open', link: { pageId: 4, params: { item: 'nodeId' }, requiredParams: ['item'] } }]);
    expect(actionsFor(actions, target)[0].href).toBe('/appbuilder/4/view?item=P-7');
    expect(nodeActionRow(target)).toMatchObject({ nodeId: 'P-7', nodeLabel: 'Desk lamp', nodeGroup: 'product', revenue: 12125.85 });
  });

  it('a workflow entry needs a label and a workflow; the node row becomes its input', () => {
    const actions = parseNodeActions([
      { label: 'Flag', workflow: { workflowName: 'Flag item' }, refreshQueries: true },
      { label: 'No workflow', workflow: {} },
      { workflow: { workflowName: 'No label' } }
    ]);
    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({ kind: 'workflow', refreshQueries: true });
    const trigger = nodeWorkflowTrigger({ workflowName: 'Flag item', additionalPayload: '{"reason":"check"}' }, nodeActionRow(target));
    expect(JSON.parse(trigger.additionalPayload)).toEqual({ reason: 'check', selectedRow: nodeActionRow(target) });
    expect(trigger.requiresSelection).toBe(false);
  });

  it('draws page links as links and the other actions as buttons', () => {
    render(
      <GraphNodeCard
        theme={getVizTheme('light')}
        title="Desk lamp"
        rows={[]}
        actions={[
          { key: 'link-0', label: 'Open item', href: '/appbuilder/4/view?item=P-7', onClick: () => undefined },
          { key: 'hide-1', label: 'Hide', icon: 'hide', onClick: () => undefined }
        ]}
        corner="top-left"
        onCopy={() => undefined}
        onClose={() => undefined}
      />
    );
    expect(screen.getByRole('link', { name: /Open item/ }).getAttribute('href')).toBe('/appbuilder/4/view?item=P-7');
    expect(screen.getByRole('button', { name: /Hide/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Open item/ })).toBeNull();
  });
});

describe('node card detail formats', () => {
  it('honours series format texts such as currency:GBP:0', () => {
    const text = formatValue(12125.85, 'currency:GBP:0');
    expect(text).toContain('12,126');
    expect(text).toContain('GBP');
    const rows = tooltipRows([{ field: 'revenue', label: 'Revenue', format: 'currency:GBP:0' }], target.data, 'target', s => s);
    expect(rows[0].value).toBe(text);
    expect(formatValue(0.256, 'percent:0')).toBe('26%');
  });
});
