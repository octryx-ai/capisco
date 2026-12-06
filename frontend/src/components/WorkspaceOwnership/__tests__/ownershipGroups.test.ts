import { describe, expect, it } from 'vitest';
import { ALL_WORKSPACES, groupByOwner, importQuery, inPickedWorkspace } from '../ownershipGroups';
import { contextWorkspace } from '../useBuilderWorkspace';
import { parseUserNames } from '../WorkspaceOwnersField';
import { pageRunHeaders, PAGE_HEADER } from '../../../services/pageRunHeaders';

const items = [
  { id: 1, workspaceId: 7 },
  { id: 2, workspaceId: null },
  { id: 3, workspaceId: 8 },
  { id: 4 }
];

describe('builder lists by owner', () => {
  it('shows the picked workspace first and the Global objects second, never another workspace', () => {
    const { own, global } = groupByOwner(items, 7);
    expect(own.map(i => i.id)).toEqual([1]);
    expect(global.map(i => i.id)).toEqual([2, 4]);
  });

  it('counts every workspace object as own for "All workspaces"', () => {
    expect(groupByOwner(items, ALL_WORKSPACES).own.map(i => i.id)).toEqual([1, 3]);
  });

  it('keeps applications of the picked workspace only', () => {
    expect(inPickedWorkspace({ workspaceId: 7 }, 7)).toBe(true);
    expect(inPickedWorkspace({ workspaceId: 8 }, 7)).toBe(false);
    expect(inPickedWorkspace({ workspaceId: 8 }, ALL_WORKSPACES)).toBe(true);
  });
});

describe('defaults and request helpers', () => {
  const workspaces = [{ id: 1, key: 'administration', name: 'Administration', builtIn: true }, { id: 5, key: 'ops', name: 'Ops' }];

  it('scopes the editors to the workspace in the address, else the active one; Administration means all for admins', () => {
    const ops = { id: 5, key: 'ops', builtIn: false };
    const admin = { id: 1, key: 'administration', builtIn: true };
    expect(contextWorkspace('ops', admin, workspaces, true)).toBe(5);
    expect(contextWorkspace(null, ops, workspaces, false)).toBe(5);
    expect(contextWorkspace(null, admin, workspaces, true)).toBe(ALL_WORKSPACES);
    expect(contextWorkspace(null, admin, workspaces, false)).toBeNull();
    expect(contextWorkspace('unknown', ops, workspaces, false)).toBe(5);
    expect(contextWorkspace(null, { id: 9, key: 'sales' }, workspaces, false)).toBe(9);
  });

  it('sends the import target and the decisions as query parameters', () => {
    expect(importQuery('', {})).toBe('');
    expect(importQuery('ops', { 'datasources/A.json': 'KEEP' }))
      .toBe('&workspace=ops&decisions=' + encodeURIComponent('{"datasources/A.json":"KEEP"}'));
  });

  it('reads user names separated by commas or blanks, once each', () => {
    expect(parseUserNames('ana, ben\nana  carl,')).toEqual(['ana', 'ben', 'carl']);
  });

  it('names the page a run starts from', () => {
    (window as any).appBuilderPageId = 42;
    expect(pageRunHeaders()).toEqual({ [PAGE_HEADER]: '42' });
    (window as any).appBuilderPageId = undefined;
    expect(pageRunHeaders()).toEqual({});
  });
});
