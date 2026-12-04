/**
 * Graph v2 wiring against a stand-in for cytoscape that keeps elements, classes
 * and event handlers like the real one:
 *  - an old page (no new properties) draws plain circles: no picture classes
 *  - icons, status and badges land on the nodes as background layers (the glow only on request)
 *  - the graph styles outline, solid and card: glyphs, status marks, neutral edges, radial cards, focus mode
 *  - a double-click runs the expand statement with the node's key and adds the
 *    new neighbours to the live drawing (no rebuild, no new layout run)
 */
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { GraphComponent } from '../GraphComponent';
import { useAppBuilderStore } from '../../../store';
import { forgetIconLibrary } from '../../../icons/iconLibrary';

const cyto = vi.hoisted(() => ({ created: [] as any[] }));
vi.mock('cytoscape', () => ({
  default: (options: any) => {
    const handlers: Record<string, (evt: any) => void> = {};
    const els = new Map<string, any>();
    const makeEl = (def: any) => {
      const el: any = {
        def,
        classes: new Set<string>(
          String(def.classes || '')
            .split(' ')
            .filter(Boolean)
        ),
        dataBag: { ...def.data },
        id: () => def.data.id,
        data: (patch?: any) => (typeof patch === 'string' ? el.dataBag[patch] : patch ? Object.assign(el.dataBag, patch) : el.dataBag),
        width: () => el.dataBag.w || el.dataBag.size || 30,
        height: () => el.dataBag.h || el.dataBag.size || 30,
        toggleClass: (c: string, on: boolean) => (on ? el.classes.add(c) : el.classes.delete(c)),
        addClass: (c: string) => el.classes.add(c),
        removeClass: (c: string) => el.classes.delete(c),
        position: () => def.position || { x: 0, y: 0 },
        nonempty: () => true,
        empty: () => false,
        remove: () => {
          els.delete(def.data.id);
        }
      };
      els.set(def.data.id, el);
    };
    (options.elements || []).forEach(makeEl);
    const instance: any = {
      options,
      els,
      handlers,
      added: [] as any[],
      layouts: [] as string[],
      styles: 0,
      on: (events: string, selector: string, fn: any) => {
        const cb = typeof selector === 'function' ? selector : fn;
        events.split(' ').forEach(ev => {
          handlers[`${ev}:${typeof selector === 'string' ? selector : ''}`] = cb;
        });
        return instance;
      },
      resize: () => undefined,
      fit: () => undefined,
      zoom: () => 1,
      width: () => 600,
      height: () => 300,
      elements: () => [],
      batch: (fn: () => void) => fn(),
      nodes: () => Array.from(els.values()).filter(e => !e.def.data.source),
      edges: () => Array.from(els.values()).filter(e => !!e.def.data.source),
      getElementById: (id: string) => els.get(id) || { nonempty: () => false, empty: () => true, position: () => ({ x: 0, y: 0 }) },
      add: (defs: any[]) => {
        defs.forEach(makeEl);
        instance.added.push(...defs);
      },
      style: () => {
        instance.styles += 1;
      },
      destroy: () => undefined,
      layout: (layout: any) => ({
        run: () => {
          instance.layouts.push(layout.name);
        }
      })
    };
    cyto.created.push(instance);
    return instance;
  }
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o?: any) => o?.defaultValue || key, i18n: { language: 'en' } }) }));

class FakeResizeObserver {
  constructor(private cb: () => void) {}
  observe() {
    this.cb();
  }
  disconnect() {}
}

const rows = [
  { user: 'user-1', host: 'host-1', user_type: 'person', host_type: 'computer', cost: 166, host_cc: 'CA', health: 'down', approval: 'rejected' },
  { user: 'user-2', host: 'host-1', user_type: 'person', host_type: 'computer', cost: 20, host_cc: 'CA', health: '0', approval: 'approved' }
];
const base = {
  queryName: 'graph',
  format: 'edges',
  sourceField: 'user',
  targetField: 'host',
  sourceGroupField: 'user_type',
  targetGroupField: 'host_type',
  layout: 'cose'
};
const tile = (props: Record<string, unknown>) => ({ id: 'g', type: 'graph', content: 'Network', dataset: '7', properties: { ...base, ...props } }) as any;

beforeEach(() => {
  cyto.created.length = 0;
  forgetIconLibrary();
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  // Icon library: nothing uploaded; flag files answer with their SVG
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      String(url).includes('flags')
        ? { ok: true, text: async () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="red" d="M0 0h512v512H0z"/></svg>' }
        : { ok: true, json: async () => [] }
    )
  );
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 600 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 300 });
  act(() => useAppBuilderStore.getState().setPageQueries([{ name: 'graph', datasetId: 7, sql: 'SELECT 1' }] as any));
  act(() => useAppBuilderStore.getState().setQueryState('graph', { data: rows, isLoading: false, error: null, lastRun: new Date().toISOString() } as any));
});
afterEach(() => {
  cleanup();
  act(() => useAppBuilderStore.getState().resetPageQueries());
  vi.unstubAllGlobals();
  delete (HTMLElement.prototype as any).clientWidth;
  delete (HTMLElement.prototype as any).clientHeight;
});

it('an existing graph page without the new properties draws exactly the old circles', () => {
  render(<GraphComponent component={tile({})} editMode={false} />);
  const cy = cyto.created.at(-1);
  const nodes = cy.nodes();
  expect(nodes).toHaveLength(3);
  nodes.forEach((n: any) => {
    expect(n.classes.size).toBe(0);
    expect(n.dataBag.bgImages).toBeUndefined();
  });
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(document.querySelector('[data-graph-controls]')).toBeNull();
});

it('icons by type, a status ring on the unhealthy node (no glow), round flags as badges and edge colours by outcome', async () => {
  render(
    <GraphComponent
      component={tile({
        nodeIcons: 'true',
        sourceHighlightField: 'health',
        targetBadgeField: 'host_cc',
        edgeColorField: 'approval',
        edgeColors: '{"approved":"#2e7d32","rejected":"#c62828"}',
        edgeLabelField: 'cost',
        edgeLabelFormat: 'currency',
        edgeCurrency: 'USD'
      })}
      editMode={false}
    />
  );
  // The flag picture arrives asynchronously and is applied to the live node
  await act(async () => {
    await new Promise(r => setTimeout(r, 0));
  });
  const cy = cyto.created.at(-1);
  const user1 = cy.els.get('user-1');
  const user2 = cy.els.get('user-2');
  const host = cy.els.get('host-1');
  // user-1 (health = down): its line person icon and a ring in the status colour - the glow is gone by default
  expect(user1.classes.has('apb-graph-icon')).toBe(true);
  expect(user1.classes.has('apb-graph-status')).toBe(true);
  expect(user1.dataBag.bgImages).toHaveLength(1);
  expect(decodeURIComponent(user1.dataBag.bgImages[0])).not.toContain('radialGradient');
  expect(decodeURIComponent(user1.dataBag.bgImages[0])).toContain('stroke-linecap="round"');
  // user-2 (health = 0): only the icon, no ring
  expect(user2.dataBag.bgImages).toHaveLength(1);
  expect(user2.classes.has('apb-graph-status')).toBe(false);
  // the host: icon + the Canadian flag as a ROUND chip
  expect(host.dataBag.bgImages).toHaveLength(2);
  const flag = decodeURIComponent(host.dataBag.bgImages[1]);
  expect(flag).toContain('<clipPath id="f"><circle');
  expect(decodeURIComponent(flag)).toContain('<svg width="128" height="128"');
  const rejectedEdge = cy.edges().find((e: any) => e.def.data.source === 'user-1');
  expect(rejectedEdge.dataBag.color).toBe('#c62828');
  expect(rejectedEdge.dataBag.label).toMatch(/\$\s?166/);
});

it('the earlier glow stays available on request (classic style, highlightEffect = glow)', () => {
  render(<GraphComponent component={tile({ nodeIcons: 'true', sourceHighlightField: 'health', highlightEffect: 'glow' })} editMode={false} />);
  const user1 = cyto.created.at(-1).els.get('user-1');
  expect(user1.dataBag.bgImages).toHaveLength(2);
  expect(decodeURIComponent(user1.dataBag.bgImages[0])).toContain('radialGradient');
  expect(user1.classes.has('apb-graph-status')).toBe(false);
});

it('the illustrated pictures only when the page asks for them', () => {
  render(<GraphComponent component={tile({ nodeIcons: 'true', iconSet: 'illustrated' })} editMode={false} />);
  const user1 = cyto.created.at(-1).els.get('user-1');
  // The illustrated person has its own colours (skin tone), the line set none
  expect(decodeURIComponent(user1.dataBag.bgImages[0])).toContain('#f2b48c');
});

describe('graph styles', () => {
  const outcome = {
    edgeColorField: 'approval',
    edgeColors: '{"approved":"#2e7d32","rejected":"#c62828"}',
    sourceHighlightField: 'health',
    targetBadgeField: 'host_cc'
  };

  it('outline: a line glyph in every node without switching icons on, status as ring + shaped mark, neutral edges with the outcome in the arrow', async () => {
    render(<GraphComponent component={tile({ graphStyle: 'outline', ...outcome })} editMode={false} />);
    await act(async () => {
      await new Promise(r => setTimeout(r, 0));
    });
    const cy = cyto.created.at(-1);
    const user1 = cy.els.get('user-1');
    expect(user1.classes.has('apb-graph-img')).toBe(true);
    expect(user1.classes.has('apb-graph-icon')).toBe(false);
    expect(user1.classes.has('apb-graph-status')).toBe(true);
    // glyph + status mark (disc with "!": health = down is critical)
    expect(user1.dataBag.bgImages).toHaveLength(2);
    expect(decodeURIComponent(user1.dataBag.bgImages[1])).toContain('<rect x="9" y="5.2"');
    const rejectedEdge = cy.edges().find((e: any) => e.def.data.source === 'user-1');
    const fineEdge = cy.edges().find((e: any) => e.def.data.source === 'user-2');
    expect(rejectedEdge.dataBag.arrow).toBe('#c62828');
    expect(rejectedEdge.dataBag.pill).toBe('#c62828');
    // approved: only the arrow says so - the pill stays neutral
    expect(fineEdge.dataBag.arrow).toBe('#2e7d32');
    expect(fineEdge.dataBag.pill).not.toBe('#2e7d32');
    // the stylesheet draws a neutral line, not the outcome colour
    const edgeRule = cy.options.style.filter((r: any) => r.selector === 'edge').at(-1);
    expect(edgeRule.style['line-color']).not.toBe('data(color)');
    expect(edgeRule.style['target-arrow-color']).toBe('data(arrow)');
  });

  it('card: a card picture with name and category, radial placement around the focus entity', () => {
    render(<GraphComponent component={tile({ graphStyle: 'card', layout: '', focusNode: 'host-1', ...outcome })} editMode={false} />);
    const cy = cyto.created.at(-1);
    const host = cy.els.get('host-1');
    expect(host.dataBag.w).toBeGreaterThan(host.dataBag.h);
    expect(decodeURIComponent(host.dataBag.bgImages[0])).toContain('>host-1<');
    // the focus entity is the middle ring
    expect(host.dataBag.ring).toBeGreaterThan(cy.els.get('user-1').dataBag.ring);
    expect(cy.layouts).toContain('preset');
  });

  it('focus mode: selecting a node dims everything outside its neighbourhood, unselecting brings it back', () => {
    render(<GraphComponent component={tile({ graphStyle: 'solid' })} editMode={false} />);
    const cy = cyto.created.at(-1);
    const classes = new Set<string>();
    const all: any = {
      addClass: (c: string) => {
        classes.add(c);
        return all;
      },
      removeClass: (c: string) => {
        c.split(' ').forEach(x => classes.delete(x));
        return all;
      }
    };
    const kept = new Set<string>();
    const keep: any = {
      removeClass: () => {
        kept.add('kept');
        return keep;
      },
      edges: () => ({ addClass: (c: string) => kept.add(c) })
    };
    cy.elements = () => all;
    cy.$ = () => ({ empty: () => true, nodes: () => ({ nonempty: () => false }) });
    act(() => cy.handlers['select:node']({ target: { id: () => 'host-1', closedNeighborhood: () => keep } }));
    expect(classes.has('apb-graph-dim')).toBe(true);
    expect(kept.has('apb-graph-near')).toBe(true);
    act(() => cy.handlers['unselect:']({}));
    expect(classes.has('apb-graph-dim')).toBe(false);
  });

  it('classic pages are untouched by focus mode', () => {
    render(<GraphComponent component={tile({})} editMode={false} />);
    const cy = cyto.created.at(-1);
    const all: any = { addClass: vi.fn(() => all), removeClass: vi.fn(() => all) };
    cy.elements = () => all;
    act(() => cy.handlers['select:node']({ target: { id: () => 'host-1', closedNeighborhood: () => all } }));
    expect(all.addClass).not.toHaveBeenCalled();
  });
});

it('double-click expands the neighbourhood into the live drawing, with the node key in the statement', async () => {
  const fetchMock = vi.fn(async (url: string, init?: any) => {
    if (String(url).includes('/api/appbuilder/icons')) return { ok: true, json: async () => [] };
    expect(JSON.parse(init.body).query).toContain("'host-1'");
    return { ok: true, json: async () => ({ rows: [{ user: 'user-9', host: 'host-1', user_type: 'person', host_type: 'computer' }] }) };
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<GraphComponent component={tile({ expandQuery: 'SELECT user, host FROM p WHERE host = ${nodeId}' })} editMode={false} />);
  const cy = cyto.created.at(-1);
  const created = cyto.created.length;
  await act(async () => {
    cy.handlers['dbltap:node']({ target: { id: () => 'host-1' } });
    await new Promise(r => setTimeout(r, 0));
  });
  expect(cy.added.map((d: any) => d.data.id)).toEqual(expect.arrayContaining(['user-9']));
  expect(cy.added.find((d: any) => d.data.id === 'user-9').position).toBeTruthy();
  // No rebuild and no new layout for an expansion
  expect(cyto.created.length).toBe(created);
  expect(cy.layouts.filter((l: string) => l === 'cose')).toHaveLength(1);
  expect(screen.getByRole('status').textContent).toMatch(/nodes and .* edges added/);
});

it('the toolbar restyles the live drawing instead of rebuilding it (View popover: curved edges); no settings column', () => {
  render(<GraphComponent component={tile({ controlPanel: 'true' })} editMode={false} />);
  const cy = cyto.created.at(-1);
  const before = cy.styles;
  expect(document.querySelector('[data-graph-toolbar="full"]')).not.toBeNull();
  expect(document.querySelector('[data-graph-controls]')).toBeNull();
  expect(document.querySelectorAll('input[type="range"]')).toHaveLength(0);
  act(() => {
    (document.querySelector('[data-viz-action="view"]') as HTMLElement).click();
  });
  act(() => {
    (document.querySelector('[data-viz-switch="curved"]') as HTMLElement).click();
  });
  expect(cy.styles).toBeGreaterThan(before);
  expect(cyto.created.at(-1)).toBe(cy);
});

it('an existing page keeps its few buttons, now in the canvas: zoom, fit, hide, reload, full screen - no arrangement controls', () => {
  render(<GraphComponent component={tile({})} editMode={false} />);
  expect(document.querySelector('[data-graph-toolbar="basic"]')).not.toBeNull();
  expect(document.querySelector('[data-viz-segmented="layout"]')).toBeNull();
  ['zoom-in', 'zoom-out', 'fit', 'hide', 'reload', 'fullscreen'].forEach(action =>
    expect(document.querySelector(`[data-viz-action="${action}"]`)).not.toBeNull()
  );
});

it('bundleLabel gives the bundle its own plural caption with the count', () => {
  render(
    <GraphComponent
      component={tile({ bundleTypes: 'person', bundleMin: '2', graphStyle: 'outline', bundleLabel: '+{{count}} other users' })}
      editMode={false}
    />
  );
  const bundle = cyto.created
    .at(-1)
    .nodes()
    .find((n: any) => String(n.id()).startsWith('bundle:'));
  expect(bundle.dataBag.label).toMatch(/^\+\d+ other users$/);
});

it('look-alike leaves become one "+N" node; a click opens it in the live drawing (members around it, no rebuild, no new layout)', async () => {
  render(
    <GraphComponent
      component={tile({ bundleTypes: 'person', bundleMin: '2', graphStyle: 'outline', nodeTooltipFields: '[{"field":"cost"}]' })}
      editMode={false}
    />
  );
  const cy = cyto.created.at(-1);
  const bundle = cy.nodes().find((n: any) => String(n.id()).startsWith('bundle:'));
  expect(bundle).toBeTruthy();
  expect(bundle.classes.has('apb-graph-bundle')).toBe(true);
  expect(bundle.dataBag.label).toBe('+{{count}} {{type}}');
  expect(cy.nodes().map((n: any) => n.id())).not.toContain('user-1');
  const created = cyto.created.length;
  const layouts = cy.layouts.length;
  await act(async () => {
    cy.handlers['tap:node']({ target: { id: () => bundle.id() } });
    await new Promise(r => setTimeout(r, 0));
  });
  expect(cy.added.map((d: any) => d.data.id)).toEqual(expect.arrayContaining(['user-1', 'user-2']));
  expect(cy.els.has(bundle.id())).toBe(false);
  expect(cyto.created.length).toBe(created);
  expect(cy.layouts.length).toBe(layouts);
});

it('legend chips count types and outcomes; switching an outcome off hides just those edges', () => {
  render(
    <GraphComponent
      component={tile({ edgeColorField: 'approval', edgeColors: '{"approved":"#2a78d6","rejected":"#c02f2f"}', graphStyle: 'outline' })}
      editMode={false}
    />
  );
  const cy = cyto.created.at(-1);
  const type = document.querySelector('[data-legend-type="person"]') as HTMLElement;
  expect(type.textContent).toContain('2');
  const rejected = document.querySelector('[data-legend-outcome="rejected"]') as HTMLElement;
  expect(rejected.textContent).toContain('1');
  act(() => {
    rejected.click();
  });
  const hidden = cy.edges().filter((e: any) => e.classes.has('apb-graph-hidden'));
  expect(hidden).toHaveLength(1);
  expect(hidden[0].def.data.source).toBe('user-1');
  expect(cy.nodes().some((n: any) => n.classes.has('apb-graph-hidden'))).toBe(false);
  expect(rejected.getAttribute('aria-pressed')).toBe('false');
});

describe('node card (a click on a node)', () => {
  // host-1 is a target: its title is the first non-empty of the listed columns, its facts and actions from its row
  const withFacts = rows.map(r => ({ ...r, host_mail: '', host_net: 'n***.*', host_key: 'k-1', user_key: r.user + '-key' }));
  const props = {
    targetTitleField: 'host_mail, host_net',
    nodeDetailFields: '[{"field":"cost","label":"Cost"},{"field":"no_such","targetField":"host_net","label":"Network","copy":true}]',
    nodeActions: JSON.stringify([
      { label: 'Open person', icon: 'user', groups: ['PERSON'], link: { pageId: 5, params: { user: 'user_key' }, requiredParams: ['user'], openIn: 'window' } },
      { label: 'All sessions', side: 'target', link: { pageId: 6, params: { key: 'host_key' }, requiredParams: ['key'] } },
      { label: 'Needs a key', link: { pageId: 7, params: { key: 'missing' }, requiredParams: ['key'] } },
      { action: 'isolate' },
      { action: 'hide' }
    ])
  };
  beforeEach(() => {
    act(() =>
      useAppBuilderStore.getState().setQueryState('graph', { data: withFacts, isLoading: false, error: null, lastRun: new Date().toISOString() } as any)
    );
  });
  const open = (id: string) => act(() => cyto.created.at(-1).handlers['tap:node']({ target: { id: () => id } }));
  const actionLabels = () => Array.from(document.querySelectorAll('[data-node-action]')).map(b => b.textContent);

  it('shows what the node is, its facts and only the actions that fit it', () => {
    render(<GraphComponent component={tile(props)} editMode={false} />);
    open('host-1');
    const card = screen.getByRole('dialog');
    expect(card.getAttribute('aria-label')).toBe('n***.*');
    expect(card.textContent).toContain('computer');
    expect(card.textContent).toContain('Network');
    expect(card.querySelector('[aria-label="Copy: Network"]')).toBeTruthy();
    // a target node: no person link (type person only), no link without its required key
    expect(actionLabels()).toEqual(['All sessions', 'Only its neighbourhood', 'Hide']);
    open('user-1');
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe('user-1');
    expect(actionLabels()).toEqual(['Open person', 'Only its neighbourhood', 'Hide']);
  });

  it('a link opens its page (here in a window); a click on the canvas closes the card', () => {
    const opened: string[] = [];
    const listen = (e: any) => opened.push(e.detail.href);
    window.addEventListener('appbuilder-open-page-window', listen);
    render(<GraphComponent component={tile(props)} editMode={false} />);
    open('user-2');
    act(() => {
      (document.querySelector('[data-node-action="link-0"]') as HTMLElement).click();
    });
    window.removeEventListener('appbuilder-open-page-window', listen);
    expect(opened).toEqual(['/appbuilder/5/view?user=user-2-key']);
    const cy = cyto.created.at(-1);
    act(() => cy.handlers['tap:']({ target: cy }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('"only its neighbourhood" hides the rest until the chip is clicked; hide takes the node away', () => {
    act(() =>
      useAppBuilderStore.getState().setQueryState('graph', {
        data: [...withFacts, { user: 'user-3', host: 'host-2', user_type: 'person', host_type: 'computer', cost: 5, host_key: 'k-2', user_key: 'k3' }],
        isLoading: false,
        error: null,
        lastRun: new Date().toISOString()
      } as any)
    );
    render(<GraphComponent component={tile(props)} editMode={false} />);
    const cy = cyto.created.at(-1);
    const hidden = () =>
      cy
        .nodes()
        .filter((n: any) => n.classes.has('apb-graph-hidden'))
        .map((n: any) => n.id())
        .sort();
    open('host-1');
    act(() => {
      (Array.from(document.querySelectorAll('[data-node-action]')).find(b => b.textContent === 'Only its neighbourhood') as HTMLElement).click();
    });
    expect(hidden()).toEqual(['host-2', 'user-3']);
    act(() => {
      (document.querySelector('[data-graph-isolated]') as HTMLElement).click();
    });
    expect(hidden()).toEqual([]);
    open('host-2');
    act(() => {
      (Array.from(document.querySelectorAll('[data-node-action]')).find(b => b.textContent === 'Hide') as HTMLElement).click();
    });
    expect(hidden()).toEqual(['host-2']);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('without nodeActions / nodeDetailFields a click opens no card (existing graphs stay as they are)', () => {
    render(<GraphComponent component={tile({ nodeTooltipFields: '[{"field":"cost"}]' })} editMode={false} />);
    open('host-1');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
