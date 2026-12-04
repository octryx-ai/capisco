import { internalPageLink } from './pageLink';

const config = { pageId: 90, params: { tenant_id: 'tenant', project_id: 'project' }, requiredParams: ['tenant_id', 'project_id'] };

test('missing tenant or project context creates no navigation target', () => {
  for (const row of [{ project: 'project-1' }, { tenant: 57 }, { tenant: ' ', project: 'project-1' }, { tenant: 57, project: null }]) {
    expect(internalPageLink(config, row)).toBeNull();
  }
});

test('complete context is encoded without changing the original identifier', () => {
  const target = internalPageLink(config, { tenant: 57, project: 'project/1&other=tenant' });
  const url = new URL(target!, 'http://test');
  expect(url.searchParams.get('project_id')).toBe('project/1&other=tenant');
  expect(url.searchParams.has('other')).toBe(false);
});

test('numeric zero remains a valid parameter and optional links keep their behaviour', () => {
  expect(internalPageLink({ pageId: 1, params: { count: 'count' } }, { count: 0 })).toBe('/appbuilder/1/view?count=0');
  expect(internalPageLink({ pageId: 1 }, {})).toBe('/appbuilder/1/view');
});

test('conflicting fixed and row values cannot satisfy a required context', () => {
  expect(internalPageLink({ ...config, constParams: { tenant_id: 58 } }, { tenant: 57, project: 'project-1' })).toBeNull();
});

test('invalid configuration remains inert', () => {
  expect(internalPageLink({ ...config, pageId: '@route.projectDetail' }, { tenant: 57, project: 'project-1' })).toBeNull();
  expect(internalPageLink({ ...config, requiredParams: 'tenant_id' }, { tenant: 57, project: 'project-1' })).toBeNull();
});
