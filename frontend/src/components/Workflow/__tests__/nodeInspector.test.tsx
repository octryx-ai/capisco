import React from 'react';
import {render, screen, cleanup} from '@testing-library/react';
import {it, expect, vi, afterEach} from 'vitest';
import NodeInspector from '../editor/NodeInspector';
import {nodeTypes} from '../editor/flowConfig';
import {applyNewNodeDefaults} from '../editor/newNodeDefaults';

/** i18next's t: a fallback string, or options with a defaultValue. */
const {t} = vi.hoisted(() => ({
  t: (key: string, fallback?: string | {defaultValue?: string}) =>
    (typeof fallback === 'string' ? fallback : fallback?.defaultValue ?? key),
}));
vi.mock('react-i18next', () => ({useTranslation: () => ({t})}));
vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({getBackendUrl: () => '', getApiHeaders: () => ({})}),
}));
afterEach(cleanup);

/** The editor's context with empty lists and no-op handlers. */
const ctxFor = (selectedNode: object) => new Proxy({
  selectedNode,
  nodes: [selectedNode], edges: [], availableRoles: ['ADMIN', 'USER'], filteredRoles: [], availableWorkflows: [],
  availableDataSources: [], calendarList: [], connectionList: [], workflowData: {name: 'w'}, workflowId: '1',
  roleSearch: '', deniedRoleSearch: '', roleQuery: '', workflowSearch: '', exprTestVarsJson: '{}', exprTestResult: null,
  translate: (_key: string, fallback: string) => fallback, t,
}, {get: (target: Record<string, unknown>, key: string) => (key in target ? target[key] : vi.fn())});

it.each(Object.keys(nodeTypes))('renders the inspector of a new %s', (type) => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ok: false, json: () => Promise.resolve([])})));
  const node = applyNewNodeDefaults({id: `${type}-1`, type, data: {label: type}}, type,
    {entryPoint: 'startEvent', setActiveTab: vi.fn()});
  render(<NodeInspector ctx={ctxFor(node)}/>);
  expect(screen.getByDisplayValue(type)).toBeTruthy();
  expect(screen.getByText('Delete Node')).toBeTruthy();
});
