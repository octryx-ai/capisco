import {describe, expect, it} from 'vitest';
import {buildWorkflowExport, filterWorkflows, formatWorkflowDate, workflowExportFileName} from '../workflowListModel';

const workflows = [
  {id: 1, name: 'Order intake', description: 'Checks new orders', entryPoint: 'startEvent', active: true},
  {id: 2, name: 'Nightly cleanup', description: '', entryPoint: 'cron', active: false}
];

describe('workflowListModel', () => {
  it('filters by status and by name, description or entry point', () => {
    expect(filterWorkflows(workflows, '', 'active').map((w) => w.id)).toEqual([1]);
    expect(filterWorkflows(workflows, '', 'inactive').map((w) => w.id)).toEqual([2]);
    expect(filterWorkflows(workflows, ' CRON ', 'all').map((w) => w.id)).toEqual([2]);
    expect(filterWorkflows(workflows, 'orders', 'all').map((w) => w.id)).toEqual([1]);
    expect(filterWorkflows(null, '', 'all')).toEqual([]);
  });

  it('shows a dash for missing, invalid and placeholder dates', () => {
    expect(formatWorkflowDate(null)).toBe('–');
    expect(formatWorkflowDate('not a date')).toBe('–');
    expect(formatWorkflowDate('1970-01-01T00:00:00Z')).toBe('–');
    expect(formatWorkflowDate('2024-05-02T10:00:00Z')).toBe(new Date('2024-05-02T10:00:00Z').toLocaleDateString());
  });

  it('builds the export document and its file name', () => {
    const exported = buildWorkflowExport({...workflows[0], version: 3}, {nodes: [{id: 'a'}]}, '2024-01-01T00:00:00.000Z', 'localhost');
    expect(exported).toEqual({
      name: 'Order intake', description: 'Checks new orders', entryPoint: 'startEvent', nodes: [{id: 'a'}], edges: [],
      version: 3, exportedAt: '2024-01-01T00:00:00.000Z', exportedFrom: 'localhost'
    });
    expect(workflowExportFileName('Order  intake')).toBe('workflow_order_intake.json');
  });
});
