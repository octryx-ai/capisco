import { describe, it, expect, beforeEach } from 'vitest';
import { resolveSidebarTabTitle } from '../sidebarTabTitle';
import { getDynamicTabs, registerDynamicTab } from '../dynamicTabs';

describe('opened page title template', () => {
  beforeEach(() => sessionStorage.clear());
  it('resolves the current URL params, preserving large IDs exactly', () => {
    expect(resolveSidebarTabTitle('Record ${param.event_id}', '?event_id=9223372036854775807', 'Workspace')).toBe('Record 9223372036854775807');
  });
  it.each([undefined, '', '   ', 'Record ${param.missing}', 'Record ${param.event_id', 'Record ${input.event_id}', 'Record ${param.toString}'])(
    'falls back for empty, missing or unsupported templates: %s',
    template => {
      expect(resolveSidebarTabTitle(template, '?event_id=123', 'Workspace')).toBe('Workspace');
    }
  );
  it('falls back if any referenced value is empty', () => {
    expect(resolveSidebarTabTitle('Record ${param.event_id}', '?event_id=+', 'Workspace')).toBe('Workspace');
    expect(resolveSidebarTabTitle('${param.tenant} / ${param.event_id}', '?event_id=123', 'Workspace')).toBe('Workspace');
  });
  it('allows literal labels and decoded URL values as plain text', () => {
    expect(resolveSidebarTabTitle('Overview', '', 'Workspace')).toBe('Overview');
    expect(resolveSidebarTabTitle('Record ${param.event_id}', '?event_id=%3Cimg%20src%3Dx%3E', 'Workspace')).toBe('Record <img src=x>');
  });
  it('ignores global stale selection and parameters', () => {
    (window as any).appBuilderPageParams = { event_id: 'OLD' };
    expect(resolveSidebarTabTitle('Record ${param.event_id}', '?event_id=NEW', 'Workspace')).toBe('Record NEW');
    expect(resolveSidebarTabTitle('Record ${param.event_id}', '', 'Workspace')).toBe('Workspace');
    delete (window as any).appBuilderPageParams;
  });
  it('retains path identity for two cases and updates only the same path on reload', () => {
    sessionStorage.setItem('currentAppId', '34');
    for (const id of ['123', '124', '123']) {
      const path = '/friendly/workspace?event_id=' + id;
      registerDynamicTab({ path, title: resolveSidebarTabTitle('Record ${param.event_id}', '?event_id=' + id, 'Workspace') });
    }
    expect(getDynamicTabs().map(t => [t.id, t.path, t.title, t.appId])).toEqual([
      ['/friendly/workspace?event_id=124', '/friendly/workspace?event_id=124', 'Record 124', '34'],
      ['/friendly/workspace?event_id=123', '/friendly/workspace?event_id=123', 'Record 123', '34']
    ]);
  });
});
