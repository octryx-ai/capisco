import { describe, expect, it, vi } from 'vitest';
import { applyValidationToNode, eventNodeProblem, getValidationMessageFor, validateNodeBasic } from '../editor/nodeValidation';
import { applyNewNodeDefaults } from '../editor/newNodeDefaults';

const tr = (_key, fallback) => fallback;
const node = (type, configuration) => ({ id: 'n1', type, data: { configuration } });

describe('workflow node validation', () => {
  it('requires a title and an in-app path link for event nodes', () => {
    expect(eventNodeProblem({}, tr)).toBe('A title is required.');
    expect(eventNodeProblem({ title: 'Hi' }, tr)).toMatch(/link is required/);
    expect(eventNodeProblem({ title: 'Hi', link: '//evil.example' }, tr)).toMatch(/inside the application/);
    expect(eventNodeProblem({ title: 'Hi', link: '/inbox' }, tr)).toBeNull();
    expect(eventNodeProblem({ title: 'Hi', eventType: 'EMAIL' }, tr)).toBeNull();
  });

  it('reports the key-value rules by operation', () => {
    expect(getValidationMessageFor(node('keyValueNode', {}), tr)).toBe('Key is required.');
    expect(getValidationMessageFor(node('keyValueNode', { key: 'k', operation: 'SET' }), tr)).toMatch(/Value is required/);
    expect(validateNodeBasic(node('keyValueNode', { key: 'k', operation: 'EXPIRE', ttlSeconds: 5 }), tr)).toBe(true);
  });

  it('treats node types without a rule as configured', () => {
    expect(getValidationMessageFor(node('timerNode', {}), tr)).toBeNull();
    expect(validateNodeBasic(node('timerNode', {}), tr)).toBe(true);
  });

  it('adds and removes the red ring', () => {
    const invalid = applyValidationToNode({ ...node('expressionNode', {}), className: 'x' }, tr);
    expect(invalid.className).toBe('x ring-2 ring-red-500');
    expect(invalid.data.configured).toBe(false);
    const valid = applyValidationToNode({ ...invalid, data: { configuration: { expression: '1' } } }, tr);
    expect(valid.className).toBe('x');
    expect(valid.data.configured).toBe(true);
  });
});

describe('new node defaults', () => {
  const dropped = (type) => ({ id: 'n', type, data: {} });

  it('copies the entry point onto a start node and allows all roles', () => {
    const n = applyNewNodeDefaults(dropped('startNode'), 'startNode', { entryPoint: 'orders', setActiveTab: vi.fn() });
    expect(n.data).toMatchObject({ entryPoint: 'orders', isPublic: true, allowedRoles: [] });
  });

  it('wires the sub-editor tab of an aggregator node', () => {
    const setActiveTab = vi.fn();
    const n = applyNewNodeDefaults(dropped('aggregatorNode'), 'aggregatorNode', { entryPoint: undefined, setActiveTab });
    expect(n.data.configuration).toEqual({ groupBy: [], aggregations: [] });
    n.data.onOpenEditor('n');
    expect(setActiveTab).toHaveBeenCalledWith('aggregator:n');
  });

  it('leaves unknown types untouched', () => {
    const n = applyNewNodeDefaults(dropped('auditNode'), 'auditNode', { entryPoint: 'x', setActiveTab: vi.fn() });
    expect(n.data).toEqual({});
  });
});
