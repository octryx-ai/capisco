import { describe, it, expect, afterEach } from 'vitest';
import { evaluateCondition } from '../utils/referenceResolver';
import { evaluateBindingExpression, resolveBindingString, resolveRowBindings, resolveHandlerRowBindings } from '../utils/binding';

const state = (variables: Record<string, any>): any => ({ variables, componentStates: {}, queryStates: {}, globals: {} });
const ctx = (extra: Record<string, any> = {}): any => ({ selection: null, queries: {}, params: {}, user: null, vars: {}, ...extra });

describe('data in conditions and bindings is never executed', () => {
  afterEach(() => { delete (window as any).__pwned; });

  it('a variable value spliced into a condition does not run (referenceResolver)', () => {
    evaluateCondition('{{variables.name}} == 1', state({ name: '(window.__pwned = 1)' }));
    evaluateCondition("'{{variables.name}}' === 'x'", state({ name: "x' || (window.__pwned = 1) || '" }));
    expect((window as any).__pwned).toBeUndefined();
  });

  it('conditions still compare values', () => {
    expect(evaluateCondition('{{variables.count}} > 0', state({ count: 5 }))).toBe(true);
    expect(evaluateCondition('{{variables.count > 3 && variables.count < 10}}', state({ count: 5 }))).toBe(true);
    expect(evaluateCondition("'{{variables.s}}' === 'open'", state({ s: 'open' }))).toBe(true);
    expect(evaluateCondition('{{variables.list}}.includes(2)', state({ list: [1, 2] }))).toBe(true);
    expect(evaluateCondition('{{variables.count}} > 0', state({ count: 0 }))).toBe(false);
  });

  it('a row value with a binding inside does not run when the action resolves it', () => {
    const handlers = resolveRowBindings([{ actionType: 'navigate', config: { url: '/x/{{row.name}}' } }],
      { name: '{{ (window.__pwned = 1) }}' });
    resolveBindingString(handlers[0].config.url, ctx());
    expect((window as any).__pwned).toBeUndefined();
  });

  it('binding expressions cannot reach code', () => {
    for (const attack of ['(window.__pwned = 1)', 'constructor.constructor("window.__pwned=1")()',
      'selection.constructor.constructor("window.__pwned=1")()', "''.constructor.constructor('window.__pwned=1')()",
      'fetch("//evil")', 'eval("1")', 'Function("window.__pwned=1")()', 'queries.__proto__']) {
      const result = evaluateBindingExpression(attack, ctx({ selection: { a: 1 } }));
      expect(result.value === undefined || result.error !== undefined, attack).toBe(true);
    }
    expect((window as any).__pwned).toBeUndefined();
  });

  it('runJavaScript source keeps its text: row data is not spliced into code', () => {
    const [handler] = resolveHandlerRowBindings([{ actionType: 'runJavaScript', config: { code: "alert('{{row.name}}')" } }],
      { name: "'); window.__pwned = 1; ('" });
    expect(handler.config.code).toBe("alert('{{row.name}}')");
  });

  it('the documented binding forms keep working', () => {
    const c = ctx({ selection: { amount: 12.345, name: 'Ann' }, queries: { orders: { data: [{ value: null }] } }, vars: { count: 2 } });
    expect(evaluateBindingExpression("queries.orders.data.length > 0 ? 'yes' : 'no'", c).value).toBe('yes');
    expect(evaluateBindingExpression('selection.amount.toFixed(2)', c).value).toBe('12.35');
    expect(evaluateBindingExpression('selection && Object.keys(selection).length > 0', c).value).toBe(true);
    expect(evaluateBindingExpression('queries.orders.data[0]?.value == null', c).value).toBe(true);
    expect(evaluateBindingExpression('queries.missing?.data[0].value', c).value).toBeUndefined();
    expect(evaluateBindingExpression("!queries.orders.loading && vars.count >= 2", c).value).toBe(true);
    expect(evaluateBindingExpression("selection.name.toUpperCase() + '!'", c).value).toBe('ANN!');
    expect(evaluateBindingExpression("['a', 'b'].includes('b')", c).value).toBe(true);
    expect(evaluateBindingExpression('vars.missing ?? 7', c).value).toBe(7);
    expect(evaluateBindingExpression('-vars.count * 3 % 4', c).value).toBe(-2);
    expect(evaluateBindingExpression('unknownName + 1', c).error).toBeDefined();
  });
});
