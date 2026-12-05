import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { ApprovalPanelComponent } from './ApprovalPanelComponent';
import { approvalSummary } from '../../../services/approvalSummary';

const state = vi.hoisted(() => ({
  approvals: [] as any[],
  t: (key: string, options: any) => {
    if (key === 'queue.approvals') return 'Approvals for the night shift';
    return options?.defaultValue === '' ? '' : options?.defaultValue ?? key;
  }
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: state.t }) }));
vi.mock('../../../services/approvalService', () => ({ default: { getActionable: async () => state.approvals } }));

const panel = (content?: string) => ({ id: 'approvals', type: 'approvalpanel', content, properties: { refreshSeconds: 0 } });

test('each request shows its input summary so approvers can tell requests apart', async () => {
  state.approvals = [
    { approvalId: 'a1', title: 'Approve work order WO-1', requestedBy: 'u', workflowId: 1, workflowVersion: 1, status: 'PENDING',
      inputSummary: [{ label: 'order', value: 'WO-1' }, { label: 'site', value: 'North' }] },
    { approvalId: 'a2', title: 'Approve work order', requestedBy: 'u', workflowId: 1, workflowVersion: 1, status: 'PENDING',
      inputData: '{"orderId":"WO-2","_dryRun":false,"lines":[1]}' }
  ];
  const r = render(<ApprovalPanelComponent component={panel('Open approvals')} editMode={false} />);
  await waitFor(() => expect(r.getAllByTestId('approval-summary')).toHaveLength(2));
  const [first, second] = r.getAllByTestId('approval-summary');
  expect(first.textContent).toBe('order: WO-1site: North');
  expect(second.textContent).toBe('orderId: WO-2');
});

test('a t: key as content is translated', async () => {
  state.approvals = [];
  const r = render(<ApprovalPanelComponent component={panel('t:queue.approvals')} editMode={false} />);
  expect(r.getByText('Approvals for the night shift')).toBeVisible();
  await waitFor(() => expect(r.getByText('No open approvals')).toBeVisible());
});

test('the summary keeps at most five entries and skips internal and nested inputs', () => {
  const inputData = { _dryRun: true, a: 1, b: { x: 1 }, c: 'x', d: true, e: 2, f: 3, g: 4 };
  expect(approvalSummary({ inputData }).map(item => item.label)).toEqual(['a', 'c', 'd', 'e', 'f']);
  expect(approvalSummary({ inputSummary: '[{"label":"id","value":"7"}]' })).toEqual([{ label: 'id', value: '7' }]);
  expect(approvalSummary({ inputData: 'not json' })).toEqual([]);
});
