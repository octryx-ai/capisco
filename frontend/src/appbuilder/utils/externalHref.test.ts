import { describe, expect, it } from 'vitest';
import { externalHref } from './externalHref';
import { resolveDeep, type BindingContext } from './binding';

const ctx: BindingContext = { selection: null, queries: {}, params: {}, user: null, vars: {} };

describe('externalHref', () => {
  it('dials a phone number: only digits and a leading +', () => {
    expect(externalHref('tel:${value}', '+1 555 010 01 00')).toBe('tel:+15550100100');
    expect(externalHref('tel:${value}', '0555 / 010-01-00')).toBe('tel:05550100100');
    expect(externalHref('tel:${value}', '+1+555 0100')).toBe('tel:+15550100');
  });

  it('survives the page bindings, which consume {{value}}', () => {
    // a page resolves {{...}} in every widget property before the widget sees it (utils/binding)
    const fields = JSON.stringify([{ field: 'phone', hrefTemplate: 'tel:${value}' }, { field: 'old', hrefTemplate: 'tel:{{value}}' }]);
    const [modern, legacy] = JSON.parse(resolveDeep({ fields }, ctx).fields);
    expect(externalHref(modern.hrefTemplate, '+1 555 0100199')).toBe('tel:+15550100199');
    expect(legacy.hrefTemplate).toBe('tel:');
    expect(externalHref(legacy.hrefTemplate, '+1 555 0100199')).toBeNull();
    expect(externalHref('tel:{{value}}', '+1 555 0100199')).toBe('tel:+15550100199');
  });

  it('encodes the value for mail and web links, so it cannot change scheme or target', () => {
    expect(externalHref('mailto:${value}', 'a@example.com')).toBe('mailto:a%40example.com');
    expect(externalHref('https://example.org/q=${value}', 'x y/../z')).toBe('https://example.org/q=x%20y%2F..%2Fz');
    expect(externalHref('http://example.org/${value}', 'a')).toBe('http://example.org/a');
    expect(externalHref('${value}', 'javascript:alert(1)')).toBeNull();
  });

  it('refuses every other scheme, empty values and templates without the value', () => {
    for (const template of ['javascript:${value}', 'JAVASCRIPT:${value}', 'data:text/html,${value}', 'vbscript:${value}',
      '//evil.example/${value}', '/relative/${value}', 'ftp://host/${value}'])
      expect(externalHref(template, 'x')).toBeNull();
    expect(externalHref('tel:${value}', '')).toBeNull();
    expect(externalHref('tel:${value}', '   ')).toBeNull();
    expect(externalHref('tel:${value}', null)).toBeNull();
    expect(externalHref('tel:${value}', 'abc')).toBeNull();
    expect(externalHref('tel:+15555550100', '+1 555')).toBeNull();
    expect(externalHref(undefined, '+1 555')).toBeNull();
  });
});
