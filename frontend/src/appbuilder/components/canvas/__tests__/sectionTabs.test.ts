import { parseSectionTabs, roleHiddenTabs, sectionComponents } from '../sectionTabs';
test('malformed or duplicate tab configuration preserves existing content', () => {
  const components: any = [{ id: 'x', properties: { sectionTab: 'history' } }];
  for (const input of [
    '{',
    JSON.stringify([
      { id: 'history', label: 'History' },
      { id: 'history', label: 'Duplicate' }
    ]),
    JSON.stringify([{ id: '<script>', label: 'Bad' }])
  ]) {
    const tabs = parseSectionTabs(input);
    expect(tabs).toEqual([]);
    expect(sectionComponents(components, tabs, '')).toBe(components);
  }
});
test('unassigned and obsolete sections remain reachable while inactive sections are isolated', () => {
  const tabs = parseSectionTabs('[{"id":"overview","label":"Overview"}]');
  const components: any = [{ id: 'shared' }, { id: 'obsolete', properties: { sectionTab: 'old' } }, { id: 'selected', properties: { sectionTab: 'overview' } }];
  expect(sectionComponents(components, tabs, 'overview')).toHaveLength(3);
  expect(
    sectionComponents([...components, { id: 'hidden', properties: { sectionTab: 'history' } }], [...tabs, { id: 'history', label: 'History' }], 'overview')
  ).toHaveLength(3);
});
test('a tab for some roles only: other users get neither the tab nor its widgets, the roles named do', () => {
  const tabs = parseSectionTabs('[{"id":"overview","label":"Overview"},{"id":"fields","label":"All fields","visibleRoles":"ADMIN"}]');
  expect([...roleHiddenTabs(tabs, ['USER'])]).toEqual(['fields']);
  expect(roleHiddenTabs(tabs, ['ROLE_ADMIN']).size).toBe(0);
  expect(roleHiddenTabs(parseSectionTabs('[{"id":"a","label":"A"}]'), []).size).toBe(0);
});
