import { assistantApplications } from '../navigation';
const platform = {
  id: 81,
  name: 'Platform',
  startPath: '/appbuilder',
  menu: [{ id: 1, type: 'section', visible: true, children: [{ path: '/appbuilder' }, { path: '/workflows' }] }]
};
const paths = (apps: any[]) => JSON.stringify(apps.map(a => a.menu));
it('places assistant in the real admin Platform without changing original applications', () => {
  const original = JSON.stringify(platform),
    apps = assistantApplications([platform], { visible: true }, ['ADMIN']);
  expect(apps).toHaveLength(1);
  expect(apps[0].id).toBe(81);
  expect(paths(apps)).toContain('/assistant-settings');
  expect(paths(apps)).toContain('/assistant');
  expect(paths(apps)).toContain('/appbuilder');
  expect(JSON.stringify(platform)).toBe(original);
});
it('gives an allowed USER only a Platform assistant entry, never builder/admin links', () => {
  const apps = assistantApplications([], { visible: true }, ['USER']);
  expect(apps[0].name).toBe('Platform');
  expect(apps[0].startPath).toBe('/assistant');
  expect(paths(apps)).not.toMatch(/appbuilder|workflow|assistant-settings/);
  expect(paths(assistantApplications([platform], { visible: true }, ['USER']))).not.toMatch(/appbuilder|workflow|assistant-settings/);
});
it('hides chat for DENY/noGrant but preserves ADMIN access management with inference disabled', () => {
  expect(assistantApplications([], { visible: false }, ['USER'])).toEqual([]);
  const result = assistantApplications([platform], { visible: false }, ['ROLE_ADMIN']);
  expect(paths(result)).toContain('/assistant-settings');
  expect(paths(result)).not.toContain('"/assistant"');
});
