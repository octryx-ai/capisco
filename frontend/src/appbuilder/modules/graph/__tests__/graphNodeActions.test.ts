import { actionsFor, neighbourhoodOf, parseNodeActions } from '../graphNodeActions';
import { buildGraphFromEdgeList, firstText, nodeCaption } from '../graphModel';

const node = (patch: Record<string, unknown> = {}) => ({
  id: 'n',
  label: 'N',
  group: 'E-mail',
  degree: 1,
  side: 'target' as const,
  data: { tenant_id: 7, kind: 'email', key: 'k1', value: 'a***@example.com' },
  ...patch
});

describe('nodeActions', () => {
  it('keeps links with a label and the built-in actions, drops what cannot work', () => {
    const parsed = parseNodeActions(
      JSON.stringify([
        { label: 'All', link: { pageId: 3, params: { k: 'key' } } },
        { link: { pageId: 3 } },
        { action: 'isolate' },
        { action: 'copy' },
        { action: 'copy', field: 'value', label: 'Copy value' },
        { action: 'explode' },
        'nonsense'
      ])
    );
    expect(parsed.map(a => a.kind)).toEqual(['link', 'isolate', 'copy']);
    expect(parseNodeActions('not json')).toEqual([]);
  });

  it('filters by type (case-insensitive) and side, fills links from the node row and skips empty required keys', () => {
    const actions = parseNodeActions([
      {
        label: 'Search',
        groups: ['e-mail'],
        link: { pageId: 4, params: { tenant_id: 'tenant_id', entity_type: 'kind', entity_key: 'key' }, requiredParams: ['entity_key'] }
      },
      { label: 'Person', groups: ['Team'], link: { pageId: 5, params: { team: 'key' } } },
      { label: 'Sources only', side: 'source', action: 'hide' },
      { label: 'Missing', link: { pageId: 6, params: { x: 'nope' }, requiredParams: ['x'] } },
      { action: 'copy', field: 'value' },
      { action: 'copy', field: 'nope' }
    ]);
    const out = actionsFor(actions, node() as any);
    expect(out.map(a => a.label || a.kind)).toEqual(['Search', 'copy']);
    expect(out[0].href).toBe('/appbuilder/4/view?tenant_id=7&entity_type=email&entity_key=k1');
  });

  it('the neighbourhood of a node is the node and its direct neighbours', () => {
    const edges = [
      { source: 'a', target: 'b' },
      { source: 'c', target: 'a' },
      { source: 'c', target: 'd' }
    ];
    expect([...neighbourhoodOf('a', edges)].sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('attribute column lists', () => {
  it('take the first non-empty column, per node side', () => {
    expect(firstText({ a: '', b: ' x ', c: 'y' }, 'a, b,c')).toBe('x');
    expect(firstText({ a: null }, 'a')).toBe('');
    const g = buildGraphFromEdgeList([{ s: 'host', t: 'mail:1', s_title: 'C', t_mail: '', t_net: '1.2.*.*' }], {
      sourceField: 's',
      targetField: 't',
      nodeAttributes: { title: { source: 's_title', target: 't_mail,t_net' } }
    });
    expect(g.nodes.map(n => n.attrs?.title)).toEqual(['C', '1.2.*.*']);
  });
});

describe('node caption', () => {
  it('a caption that only repeats the type gives way to the title; a real caption stays', () => {
    expect(nodeCaption({ label: 'E-mail', group: 'e-mail', attrs: { title: 'j***@example.com #AB12' } })).toBe('j***@example.com #AB12');
    expect(nodeCaption({ label: 'T-Mobile · AT', group: 'IP network', attrs: { title: '1.2.*.* #CD34' } })).toBe('T-Mobile · AT');
    expect(nodeCaption({ label: 'E-mail', group: 'E-mail' })).toBe('E-mail');
  });
});
