import React from 'react';
import { render } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';

// The row the HTML tile fills in: in the attack it is a database value the attacker controls.
const rowHolder = vi.hoisted(() => ({ row: null as Record<string, any> | null }));
vi.mock('../hooks/useDetailRow', () => ({ useDetailRow: () => ({ row: rowHolder.row, message: null }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue ?? k }) }));

import { HtmlComponent } from '../modules/html/HtmlComponent';
import { CardComponent } from '../modules/card/CardComponent';

const html = (template: string, row: Record<string, any> | null = null) => {
  rowHolder.row = row;
  const component: any = { id: 'h', type: 'html', content: '', properties: { html: template } };
  return render(<HtmlComponent component={component} editMode={false} />).container;
};

/** Every element that would run script: event handler attributes, script tags, javascript: links. */
const dangerous = (root: HTMLElement) => {
  const found: string[] = [];
  root.querySelectorAll('*').forEach(el => {
    for (const attr of Array.from(el.attributes)) {
      if (/^on/i.test(attr.name)) found.push(`${el.tagName}[${attr.name}]`);
      if (/^(href|src|xlink:href|action|formaction)$/i.test(attr.name) && /^\s*(javascript|data|vbscript):/i.test(attr.value.replace(/[\u0000- ]/g, ''))) {
        found.push(`${el.tagName}[${attr.name}=${attr.value}]`);
      }
    }
    if (/^(SCRIPT|IFRAME|OBJECT|EMBED)$/i.test(el.tagName)) found.push(el.tagName);
  });
  return found;
};

describe('HTML widgets do not run script from data, parameters or templates', () => {
  beforeEach(() => { (window as any).appBuilderPageParams = {}; });
  afterEach(() => { delete (window as any).appBuilderPageParams; rowHolder.row = null; });

  it('a row value that leaves the attribute and opens a tag stays text', () => {
    const root = html('<p title="${name}">${name}</p>', { name: '"><img src=x onerror=alert(1)>' });
    expect(dangerous(root)).toEqual([]);
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('a URL parameter cannot add markup (${param.x})', () => {
    (window as any).appBuilderPageParams = { x: '"><svg onload=alert(1)>' };
    const root = html('<div>${param.x}</div>');
    expect(dangerous(root)).toEqual([]);
    expect(root.querySelector('svg')).toBeNull();
  });

  it('the regex-sanitizer bypasses with "/" instead of a space are cleaned', () => {
    const root = html('<img src=x/onerror=alert(1)><img/onerror=alert(2) src=x><svg/onload=alert(3)></svg>');
    expect(dangerous(root)).toEqual([]);
  });

  it('an entity-encoded javascript: link is removed', () => {
    const root = html('<a href="&#106;avascript:alert(1)">x</a><a href="java&#x09;script:alert(2)">y</a>');
    expect(dangerous(root)).toEqual([]);
  });

  it('script, iframe and svg handlers in the template are removed, safe markup stays', () => {
    const root = html('<b>bold</b><script>alert(1)</script><iframe src="javascript:alert(1)"></iframe>'
      + '<svg><a xlink:href="javascript:alert(1)"><text>t</text></a></svg><a href="https://example.org">ok</a>');
    expect(dangerous(root)).toEqual([]);
    expect(root.querySelector('b')?.textContent).toBe('bold');
    expect(root.querySelector('a[href="https://example.org"]')).not.toBeNull();
  });

  it('${html:field} opts out of escaping but is still cleaned', () => {
    const root = html('<div>${html:note}</div>', { note: '<em>kept</em><img src=x onerror=alert(1)>' });
    expect(root.querySelector('em')?.textContent).toBe('kept');
    expect(dangerous(root)).toEqual([]);
  });

  it('Card body: a page parameter cannot add markup', () => {
    (window as any).appBuilderPageParams = { x: '<img src=x onerror=alert(1)>' };
    const component: any = { id: 'c', type: 'card', content: '<p>${param.x}</p>', properties: {} };
    const root = render(<CardComponent component={component} editMode={false} />).container;
    expect(dangerous(root)).toEqual([]);
    expect(root.querySelector('p')?.textContent).toBe('<img src=x onerror=alert(1)>');
  });
});
