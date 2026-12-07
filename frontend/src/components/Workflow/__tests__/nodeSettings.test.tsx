import React from 'react';
import {render, screen, cleanup, fireEvent} from '@testing-library/react';
import {it, expect, vi, afterEach, describe} from 'vitest';
import NodeInspector, {resultName} from '../editor/NodeInspector';
import {getValidationMessageFor, validateNodeBasic} from '../editor/nodeValidation';
import NodeSidebar, {paletteName} from '../NodeSidebar';
import {waitFor} from '@testing-library/react';

vi.mock('react-i18next', () => ({useTranslation: () => ({t: (k: string, f?: any) => (typeof f === 'string' ? f : f?.defaultValue ?? k), i18n: {language: 'en', on: () => {}, off: () => {}}})}));
vi.mock('../../../context/AuthContext', () => ({useAuth: () => ({getBackendUrl: () => '', getApiHeaders: () => ({})})}));
vi.mock('../../../hooks/useDynamicTranslation', () => ({default: () => ({translate: (_k: string, f: string) => f, currentLanguage: 'en'})}));
vi.mock('../editor/useWorkflowExtensionNodes', () => ({default: () => [], extensionNodeData: (n: any) => n}));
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
    expect(paletteName('listEntryNode')).toBe('List entry');
    expect(paletteName('actionNode')).toBeUndefined();
  });

  it('lock and upsert choose their data source by name', () => {
    const change = vi.fn();
    render(<NodeInspector ctx={ctxFor(node('upsertNode'), change)}/>);
    fireEvent.change(screen.getByRole('combobox', {name: /Datasource/}), {target: {value: '3'}});
    expect(change.mock.calls.at(-1)[1].configuration).toMatchObject({dataSourceId: 3, dataSourceName: 'Orders DB'});
  });

  it('palette entries can be added by click and by keyboard', () => {
    const add = vi.fn();
    render(<NodeSidebar onDragStart={vi.fn()} onAdd={add} existingNodes={[]}/>);
    const entry = screen.getAllByRole('button').find(b => b.textContent?.startsWith('Data Query'))!;
    fireEvent.click(entry);
    fireEvent.keyDown(entry, {key: 'Enter'});
    expect(add.mock.calls).toEqual([['dataQueryNode'], ['dataQueryNode']]);
  });

  it('a cleanup and a batch show the settings of the step they run and check them', () => {
    const change = vi.fn();
    render(<NodeInspector ctx={ctxFor(node('compensationNode', {nodeType: 'dataQueryNode', configuration: {}}), change)}/>);
    expect(screen.getByText('Choose a data source.')).toBeTruthy();
    fireEvent.change(screen.getAllByRole('combobox').find(c => (c as HTMLSelectElement).options[1]?.text === 'Orders DB')!, {target: {value: '3'}});
    expect(change.mock.calls.at(-1)[1].configuration.configuration).toMatchObject({dataSourceId: 3});
    expect(getValidationMessageFor(node('batchNode', {source: {nodeType: 'dataQueryNode', configuration: {dataSourceId: 3, query: 'SELECT 1'}}}), translate)).toBeNull();
  });

  it('a list entry is chosen from the lists and filled per column', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve({ok: true, json: () => Promise.resolve(
      url.endsWith('/columns') ? [{id: 1, columnName: 'customer', isRequired: true, displayOrder: 1}]
        : {content: [{id: 9, name: 'Watch list', uniqueIdentifier: 'ops.watch'}]})})));
    const change = vi.fn();
    const {rerender} = render(<NodeInspector ctx={ctxFor(node('listEntryNode', {operation: 'create', values: {}}), change)}/>);
    await screen.findByRole('option', {name: 'Watch list'});
    fireEvent.change(screen.getByLabelText('List *'), {target: {value: 'ops.watch'}});
    expect(change.mock.calls.at(-1)[1].configuration.list).toBe('ops.watch');
    rerender(<NodeInspector ctx={ctxFor(node('listEntryNode', {operation: 'create', list: 'ops.watch', values: {}}), change)}/>);
    fireEvent.change(await screen.findByLabelText('customer *'), {target: {value: '${input.customer}'}});
    expect(change.mock.calls.at(-1)[1].configuration.values).toEqual({customer: '${input.customer}'});
    expect(getValidationMessageFor(node('listEntryNode', {operation: 'end', list: 'ops.watch'}), translate)).toContain('which entry');
    vi.unstubAllGlobals();
  });
});
