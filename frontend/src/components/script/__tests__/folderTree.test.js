import { describe, expect, it } from 'vitest';
import { buildFolderTree, rootFolderExpansion } from '../folderTree';

const folders = [
  { id: 'b', name: 'Beta', parentId: null },
  { id: 'a', name: 'Alpha', parentId: null },
  { id: 'a2', name: 'Zeta', parentId: 'a' },
  { id: 'a1', name: 'Eta', parentId: 'a' }
];
const scripts = [
  { id: 's2', name: 'second', folderId: 'a' },
  { id: 's1', name: 'first', folderId: 'a' },
  { id: 's3', name: 'loose', folderId: null }
];

describe('folderTree', () => {
  it('nests folders and their scripts, sorted by name', () => {
    const tree = buildFolderTree(folders, scripts);
    expect(tree.map((f) => f.id)).toEqual(['a', 'b']);
    expect(tree[0].children.map((f) => f.id)).toEqual(['a1', 'a2']);
    expect(tree[0].scripts.map((s) => s.id)).toEqual(['s1', 's2']);
    expect(tree[1].children).toEqual([]);
    expect(tree[1].scripts).toEqual([]);
  });

  it('leaves the input arrays unsorted', () => {
    buildFolderTree(folders, scripts);
    expect(folders.map((f) => f.id)).toEqual(['b', 'a', 'a2', 'a1']);
    expect(scripts.map((s) => s.id)).toEqual(['s2', 's1', 's3']);
  });

  it('expands only root folders', () => {
    expect(rootFolderExpansion(folders)).toEqual({ a: true, b: true });
  });
});
