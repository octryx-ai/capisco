import {
  buildTenantTree, duplicateDataIds, groupAliasesByTenant, matchingTenantIds, tenantsWithoutDataId
} from '../tenantTree';

const TENANTS = [
  { id: 1, name: 'Host', parentId: null, externalKey: '0' },
  { id: 3, name: 'Beta', parentId: 1, externalKey: '' },
  { id: 2, name: 'Alpha', parentId: 1, externalKey: '7' },
  { id: 4, name: 'Beta child', parentId: 3, externalKey: '7' },
  { id: 5, name: 'Lost', parentId: 99, externalKey: null },
];

test('the tree sorts children by name and keeps orphans at the top', () => {
  const tree = buildTenantTree(TENANTS);
  expect(tree.roots.map(t => t.id)).toEqual([1, 5]);
  expect(tree.childrenOf.get(1).map(t => t.name)).toEqual(['Alpha', 'Beta']);
  expect([...tree.orphans]).toEqual([5]);
});

test('a search keeps matches with their ancestors, including matches by alias', () => {
  const tree = buildTenantTree(TENANTS);
  const aliasesOf = groupAliasesByTenant([{ id: 1, tenantId: 2, aliasKey: 'ALPHA_X' }]);
  expect(matchingTenantIds('  ', TENANTS, tree, aliasesOf)).toBeNull();
  expect([...matchingTenantIds('beta child', TENANTS, tree, aliasesOf)].sort()).toEqual([1, 3, 4]);
  expect([...matchingTenantIds('alpha_x', TENANTS, tree, aliasesOf)].sort()).toEqual([1, 2]);
});

test('duplicate and missing data ids are found by subtree', () => {
  expect([...duplicateDataIds(TENANTS)]).toEqual(['7']);
  expect([...tenantsWithoutDataId(TENANTS)]).toEqual([5]);
});
