import type { Assignment, HelpTargets, TargetType } from '../../../help/api';

export type TargetOption = { key: string; targetType: TargetType; targetId: number; label: string; context: string };

/** Every assignable target as one flat, searchable list: apps, pages and menu items, each with its app. */
export function targetOptions(targets: HelpTargets): TargetOption[] {
  const appName = (id?: number | null) => (id == null ? '' : targets.applications.find(a => a.id === id)?.name || '');
  return [
    ...targets.applications.map(a => ({ key: `APPLICATION:${a.id}`, targetType: 'APPLICATION' as const, targetId: a.id, label: a.name, context: '' })),
    ...targets.menuItems.map(m => ({
      key: `MENU_ITEM:${m.id}`,
      targetType: 'MENU_ITEM' as const,
      targetId: m.id,
      label: m.title,
      context: appName(m.applicationId)
    })),
    ...targets.pages.map(p => ({ key: `PAGE:${p.id}`, targetType: 'PAGE' as const, targetId: p.id, label: p.name, context: appName(p.applicationId) }))
  ];
}

export const assignmentKey = (a: Assignment) => `${a.targetType}:${a.targetId}`;

export function describeAssignment(a: Assignment, options: TargetOption[]): TargetOption {
  return (
    options.find(o => o.key === assignmentKey(a)) || {
      key: assignmentKey(a),
      targetType: a.targetType,
      targetId: a.targetId,
      label: `#${a.targetId}`,
      context: ''
    }
  );
}

/** Search over label and app, every word has to match somewhere. */
export function searchTargets(options: TargetOption[], query: string, taken: Set<string>, limit = 8): TargetOption[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return options
    .filter(o => !taken.has(o.key))
    .filter(o => words.every(w => `${o.label} ${o.context}`.toLowerCase().includes(w)))
    .slice(0, limit);
}

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

export const SLUG = /^[a-z0-9-]{1,80}$/;
