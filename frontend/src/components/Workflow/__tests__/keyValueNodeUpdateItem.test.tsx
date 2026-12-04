import React from 'react';
import {render, screen, fireEvent, waitFor, cleanup} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {ReactFlowProvider} from 'reactflow';
import KeyValueNode from '../nodes/KeyValueNode';

const {get, auth, translate} = vi.hoisted(() => ({
  get: vi.fn(),
  auth: {getBackendUrl: () => '/capisco', getApiHeaders: () => ({})},
  translate: vi.fn((_key: string, fallback: string) => fallback),
}));
vi.mock('axios', () => ({default: {get, post: vi.fn()}}));
vi.mock('../../../context/AuthContext', () => ({useAuth: () => auth}));
vi.mock('../../../hooks/useDynamicTranslation', () => ({default: () => ({translate})}));

afterEach(() => {cleanup(); get.mockReset();});

function renderNode(configuration: any) {
  const onNodeChange = vi.fn();
  get.mockResolvedValue({data: [{id: 5, name: 'orders-dynamo', sourceType: 'DYNAMODB'}]});
  render(<ReactFlowProvider><KeyValueNode id="kv1" isConnectable={true}
    data={{configuration, onNodeChange}}/></ReactFlowProvider>);
  fireEvent.click(screen.getAllByRole('button')[0]);
  return onNodeChange;
}

describe('KeyValueNode UPDATE_ITEM (nested labels)', () => {
  it('offers UPDATE_ITEM for DynamoDB writes', async () => {
    renderNode({mode: 'write', operation: 'PUT_ITEM', dataSourceId: 5, table: 'order-labels'});
    await waitFor(() => expect(screen.getByRole('option', {name: 'UPDATE_ITEM'})).toBeInTheDocument());
    expect(screen.queryByRole('option', {name: 'GET_ITEM'})).not.toBeInTheDocument();
  });

  it('edits key, set and remove as the JSON the backend reads', async () => {
    const changed = renderNode({mode: 'write', operation: 'UPDATE_ITEM', dataSourceId: 5, table: 'order-labels'});
    await waitFor(() => expect(screen.getByText('Set (path and value)')).toBeInTheDocument());
    expect(screen.getByText('Remove (path)')).toBeInTheDocument();
    expect(screen.getByText('Key')).toBeInTheDocument();
    const set = screen.getByPlaceholderText('[{"path": ["labels", "${order_id}"], "value": {"status": "shipped"}}]');
    fireEvent.change(set, {target: {value: '[{"path": ["labels", "${order}"], "value": {"status": "delivered"}}]'}});
    fireEvent.blur(set);
    expect(changed).toHaveBeenLastCalledWith('kv1', {configuration: expect.objectContaining({
      operation: 'UPDATE_ITEM', set: [{path: ['labels', '${order}'], value: {status: 'delivered'}}]})});
    const remove = screen.getByPlaceholderText('[{"path": ["labels", "${order_id}"]}]');
    fireEvent.change(remove, {target: {value: '{not json'}});
    fireEvent.blur(remove);
    expect(screen.getByText('Not valid JSON - not saved')).toBeInTheDocument();
  });
});
