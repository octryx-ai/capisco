import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { ApprovalPanelComponent } from './ApprovalPanelComponent';
import { approvalSummary } from '../../../services/approvalSummary';

const state = vi.hoisted(() => ({ approvals: [] as any[], refreshed: [] as string[] }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o: any) => o?.defaultValue ?? k }) }));
vi.mock('../../../services/approvalService', () => ({
  default: { getActionable: async () => state.approvals, approve: async () => ({}), reject: async () => ({}) }
}));
vi.mock('../../utils/pageParams', () => ({ refreshPageQueries: async () => void state.refreshed.push('queries') }));

const item = (summary: number) => ({
  approvalId: 'a1', title: 'Decide', requestedBy: 'u', workflowId: 1, workflowVersion: 1, status: 'PENDING',
  inputSummary: Array.from({ length: summary }, (_, i) => ({ label: `f${i}`, value: `v${i}` }))
});

test('shows every summary field the workflow lists, more than five, unless the panel limits them', async () => {
  state.approvals = [item(8)];
  const r = render(<ApprovalPanelComponent component={{ id: 'p', type: 'approvalpanel', properties: { refreshSeconds: 0 } }} editMode={false} />);
  await waitFor(() => expect(r.getByTestId('approval-summary').textContent).toContain('f7: v7'));
  expect(approvalSummary(item(8), 3)).toHaveLength(3);
});

test('a decision reloads the grids and queries of the page', async () => {
  state.approvals = [item(1)];
  const changed = vi.fn();
  document.addEventListener('appbuilder-data-changed', changed);
  const r = render(<ApprovalPanelComponent component={{ id: 'p', type: 'approvalpanel', properties: { refreshSeconds: 0 } }} editMode={false} />);
  fireEvent.click(await r.findByRole('button', { name: /Approve/ }));
  const confirm = await r.findByRole('button', { name: /Confirm/ });
  fireEvent.click(confirm);
  await waitFor(() => expect(changed).toHaveBeenCalled());
  expect(state.refreshed).toContain('queries');
  document.removeEventListener('appbuilder-data-changed', changed);
});
