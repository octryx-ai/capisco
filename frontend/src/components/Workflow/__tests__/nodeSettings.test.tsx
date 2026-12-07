import React from 'react';
import {render, screen, cleanup, fireEvent} from '@testing-library/react';
import {it, expect, vi, afterEach, describe} from 'vitest';
import NodeInspector, {resultName} from '../editor/NodeInspector';
import {getValidationMessageFor, validateNodeBasic} from '../editor/nodeValidation';
import {paletteName} from '../NodeSidebar';

vi.mock('react-i18next', () => ({useTranslation: () => ({t: (k: string, f?: any) => (typeof f === 'string' ? f : f?.defaultValue ?? k)})}));
vi.mock('../../../context/AuthContext', () => ({useAuth: () => ({getBackendUrl: () => '', getApiHeaders: () => ({})})}));
afterEach(cleanup);

const translate = (_k: string, fallback: string, values?: Record<string, string>) =>
  fallback.replace(/\{\{(\w+)\}\}/g, (_m, k) => values?.[k] ?? '');
const ctxFor = (selectedNode: any, handleNodeChange = vi.fn()) => new Proxy({
  selectedNode, handleNodeChange, translate, availableDataSources: [{id: 3, name: 'Orders DB'}], availableWorkflows: [
    {id: 7, name: 'Notify', currentVersion: 2}], workflowId: '1', workflowSearch: '', nodes: [selectedNode], edges: [],
}, {get: (target: Record<string, unknown>, key: string) => (key in target ? target[key] : vi.fn())});
const node = (type: string, configuration: object = {}, data: object = {}) =>
  ({id: `${type}-1a2b`, type, data: {label: type, configuration, ...data}});

describe('workflow node settings', () => {
  it('flags every node that cannot run yet, and passes it once configured', () => {
    const cases: Array<[any, any]> = [
      [node('httpRequestNode'), node('httpRequestNode', {url: 'https://x.test'})],
      [node('subflowNode'), node('subflowNode', {workflowId: 7})],
      [node('queueNode'), node('queueNode', {destination: 'orders'})],
      [node('scriptNode'), node('scriptNode', {}, {linkedScriptId: 4})],
      [node('approvalNode'), node('approvalNode', {title: 'Release'})],
      [node('joinNode', {leftKey: 'id', rightKey: 'id'}), node('joinNode', {leftVar: 'a', rightVar: 'b', leftKey: 'id', rightKey: 'id'})],
      [node('loopNode', {loopType: 'FOR_EACH'}), node('loopNode', {loopType: 'FOR_EACH', collection: 'orders'})],
      [node('upsertNode', {table: 't'}), node('upsertNode', {dataSourceId: 3, table: 't', keyColumns: 'id'})],
      [node('waitForEventNode'), node('waitForEventNode', {eventName: 'order.paid'})],
    ];
    for (const [bad, good] of cases) {
      expect(getValidationMessageFor(bad, translate), bad.type).toBeTruthy();
      expect(validateNodeBasic(bad, translate), bad.type).toBe(false);
      expect(getValidationMessageFor(good, translate), good.type).toBeNull();
    }
  });

  it('a loop over a list stores what the engine reads (collection, item name)', () => {
    const change = vi.fn();
    render(<NodeInspector ctx={ctxFor(node('loopNode', {loopType: 'FOR_EACH'}), change)}/>);
    fireEvent.change(screen.getByLabelText('List'), {target: {value: '${load_orders.data}'}});
    expect(change.mock.calls.at(-1)[1].configuration.collection).toBe('${load_orders.data}');
    expect(screen.queryByText(/Timeout/)).toBeNull();
  });

  it('group-by columns can be typed with commas and are stored as a list when left', () => {
    const change = vi.fn();
    render(<NodeInspector ctx={ctxFor(node('aggregatorNode', {aggregations: []}), change)}/>);
    const field = screen.getByLabelText('Group by columns (optional)');
    fireEvent.change(field, {target: {value: 'region, '}});
    expect((field as HTMLInputElement).value).toBe('region, ');
    fireEvent.change(field, {target: {value: 'region, product'}});
    fireEvent.blur(field);
    expect(change.mock.calls.at(-1)[1].configuration.groupBy).toEqual(['region', 'product']);
  });

  it('a subflow picked in the list stores the workflow the engine runs', () => {
    const change = vi.fn();
    render(<NodeInspector ctx={ctxFor(node('subflowNode'), change)}/>);
    fireEvent.click(screen.getByText('Notify'));
    expect(change.mock.calls.at(-1)[1].configuration).toMatchObject({workflowId: 7, workflowName: 'Notify'});
  });

  it('shows the name later steps read a result under, and names new nodes as the palette does', () => {
    expect(resultName({id: 'dataQueryNode-1', data: {label: 'Load orders'}})).toBe('Load_orders');
    render(<NodeInspector ctx={ctxFor({...node('dataQueryNode'), data: {label: 'Load orders', configuration: {}}})}/>);
    expect(screen.getByTestId('node-result-name').textContent).toContain('Load_orders');
    expect(paletteName('dataQueryNode')).toBe('Data Query');
    expect(paletteName('listEntryNode')).toBeUndefined();
  });

  it('lock and upsert choose their data source by name', () => {
    const change = vi.fn();
    render(<NodeInspector ctx={ctxFor(node('upsertNode'), change)}/>);
    fireEvent.change(screen.getByRole('combobox', {name: /Datasource/}), {target: {value: '3'}});
    expect(change.mock.calls.at(-1)[1].configuration).toMatchObject({dataSourceId: 3, dataSourceName: 'Orders DB'});
  });
});
