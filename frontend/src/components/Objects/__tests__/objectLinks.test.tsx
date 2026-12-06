import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const cache = vi.hoisted(() => ({ cachedGet: vi.fn() }));
vi.mock('../../../utils/apiCache', () => cache);
vi.mock('../../../appbuilder/utils/backend', () => ({ getBackendUrl: () => '/base', getAuthHeaders: () => ({ Authorization: 'Bearer x' }) }));

import { objectPath } from '../objectLinks';
import { useObjectLinkTargets } from '../../../appbuilder/modules/aggrid/hooks/useObjectLinkTargets';
import { configureColumnLink } from '../../../appbuilder/modules/aggrid/hooks/configureColumnLink';

beforeEach(() => {
  cache.cachedGet.mockReset();
  localStorage.clear();
});

describe('objectPath', () => {
  it('opens the generic object page, with the workspace when one is named', () => {
    expect(objectPath('customer', '7')).toBe('/objects/customer/7');
    expect(objectPath('order', 'SO 1/2', 'sales')).toBe('/objects/order/SO%201%2F2?workspace=sales');
  });

  it('opens a custom page instead, with the id in its placeholder or as a parameter', () => {
    expect(objectPath('customer', '7', null, '/appbuilder/12/view?customer={id}')).toBe('/appbuilder/12/view?customer=7');
    expect(objectPath('customer', '7', null, '/appbuilder/12/view')).toBe('/appbuilder/12/view?id=7');
  });
});

describe('useObjectLinkTargets', () => {
  it('asks for the dataset only when the grid opted in, and sends no SQL', async () => {
    cache.cachedGet.mockResolvedValue({ customer_id: { type: 'customer' } });
    localStorage.setItem('capisco.workspace.active', 'sales');
    const { result } = renderHook(() => useObjectLinkTargets(true, '12'));
    await waitFor(() => expect(result.current).toEqual({ customer_id: { type: 'customer' } }));
    expect(cache.cachedGet).toHaveBeenCalledWith('/base/api/ontology/runtime/links?datasetId=12&workspace=sales', { Authorization: 'Bearer x' });

    cache.cachedGet.mockClear();
    const off = renderHook(() => useObjectLinkTargets(false, '12'));
    expect(off.result.current).toEqual({});
    expect(cache.cachedGet).not.toHaveBeenCalled();
  });
});

describe('grid object links', () => {
  const build = (properties: Record<string, unknown>) => {
    const colDef: any = {};
    const navigate = vi.fn();
    configureColumnLink({
      config: { field: 'customer_id' } as any,
      formatValue: (p: any) => String(p.value),
      component: { properties },
      column: 'customer_id',
      colDef,
      navigateRef: { current: navigate } as any,
      objectLink: { type: 'customer' }
    });
    return { colDef, navigate };
  };

  it('links a key cell to its object and navigates inside the app', () => {
    const { colDef, navigate } = build({});
    const link = colDef.cellRenderer({ value: 7, data: { customer_id: 7 } });
    expect(link.type).toBe('a');
    expect(link.props.href).toBe('/objects/customer/7');
    link.props.onClick({ button: 0, stopPropagation: vi.fn(), preventDefault: vi.fn() });
    expect(navigate).toHaveBeenCalledWith('/objects/customer/7');
    expect(colDef.cellRenderer({ value: null, data: {} })).toBe('');
  });

  it('leaves a configured link column alone', () => {
    const { colDef } = build({ linkColumns: JSON.stringify({ customer_id: { pageId: 4, params: { c: 'customer_id' } } }) });
    expect(colDef.cellRenderer({ value: 7, data: { customer_id: 7 } }).props.href).toBe('/appbuilder/4/view?c=7');
  });

  it('renders nothing extra without a link target', () => {
    const colDef: any = {};
    configureColumnLink({ config: {} as any, formatValue: String, component: { properties: {} }, column: 'x', colDef, navigateRef: { current: vi.fn() } as any });
    expect(colDef.cellRenderer).toBeUndefined();
    expect(React.isValidElement(colDef.cellRenderer)).toBe(false);
  });
});
