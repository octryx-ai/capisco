import { describe, it, expect } from 'vitest';
import { deriveWorkspaces, normalizeHexColor, WORKSPACE_COLORS, workspaceIconColor, workspaceText } from '../useWorkspaces';
import { contrastRatio } from '../../appbuilder/utils/contrast';

const apps = [
  { id: 1, name: 'Demo Module' },
  { id: 2, name: 'Business Logic' },
  { id: 5, name: 'Platform' }
];

describe('workspace fallback while /api/workspaces/mine does not exist', () => {
  it('puts the platform application into Administration, only for admins', () => {
    const admin = deriveWorkspaces(apps, true);
    expect(admin.map((w) => w.key)).toEqual(['applications', 'administration']);
    expect(admin[0].applications.map((a) => a.id)).toEqual([1, 2]);
    expect(admin[1].applications.map((a) => a.id)).toEqual([5]);
    expect(admin[1].builtIn).toBe(true);
    expect(deriveWorkspaces(apps, false).map((w) => w.key)).toEqual(['applications']);
  });
  it('returns no workspace when the user has no application', () => {
    expect(deriveWorkspaces([], false)).toEqual([]);
  });
  it('keeps white icons readable on every workspace colour', () => {
    for (const color of WORKSPACE_COLORS) expect(contrastRatio('#ffffff', color)!).toBeGreaterThanOrEqual(4.5);
  });
  it('accepts any hex colour and normalises it like the backend', () => {
    expect(normalizeHexColor('#F0A')).toBe('#ff00aa');
    expect(normalizeHexColor(' #AbCdEf ')).toBe('#abcdef');
    for (const bad of [null, undefined, '', 'ff0000', '#ff00', '#gggggg', '#ff00000', 'red']) expect(normalizeHexColor(bad)).toBeNull();
  });
  it('picks a readable icon colour on any workspace colour', () => {
    for (const color of [...WORKSPACE_COLORS, '#ffff00', '#f5f5f5', '#000000', '#4a9', '#ff6600']) {
      expect(contrastRatio(workspaceIconColor(color), normalizeHexColor(color)!)!).toBeGreaterThanOrEqual(4.5);
    }
    expect(workspaceIconColor('#43539c')).toBe('#ffffff');
    expect(workspaceIconColor('#ffff00')).not.toBe('#ffffff');
    expect(workspaceIconColor('not a colour')).toBe('#ffffff');
  });
  it('reads typed workspace texts through the translation store, typed text as fallback', () => {
    const store: Record<string, string> = { 'workspace.sales-ops.name': 'Sales (translated)' };
    const translate = (key: string, fallback: string) => store[key] ?? fallback;
    const ws = { key: 'sales-ops', name: 'Sales Operations', description: 'Review open orders' };
    expect(workspaceText(translate, ws, 'name')).toBe('Sales (translated)');
    expect(workspaceText(translate, ws, 'description')).toBe('Review open orders');
    expect(workspaceText(translate, { ...ws, description: '' }, 'description')).toBe('');
    expect(workspaceText(translate, null, 'name')).toBe('');
  });
});
