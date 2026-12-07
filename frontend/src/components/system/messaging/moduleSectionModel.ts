import { BASE_PATH } from '../../../basePath';
import type { SettingField } from './settingFieldModel';

/** A settings screen a module contributes: a record list, a form, buttons and read-only lines. */
export interface ModuleSection {
  id: string;
  group: string;
  label: string;
  description: string;
  audience: 'ADMIN' | 'SELF';
  fields: SettingField[];
  columns: { key: string; label: string }[];
  actions: SectionAction[];
}

export interface SectionAction {
  id: string;
  label: string;
  row: boolean;
  inputs: SettingField[];
  confirm?: string | null;
}

export interface SectionRow {
  id: string;
  cells: Record<string, unknown>;
  values: Record<string, string>;
  actions: string[];
}

/** What a button did; a redirect sends the browser on, e.g. to an authorisation page. */
export interface ActionOutcome {
  html?: string | null;
  ok: boolean;
  message?: string | null;
  redirectUrl?: string | null;
  preview?: string | null;
  details: string[];
}

/** The action that receives a browser coming back from an external page. */
export const RETURN_ACTION = 'return';

/** Sections grouped by their tab, in the order the server lists them. */
export const groupSections = (sections: ModuleSection[]): { group: string; sections: ModuleSection[] }[] => {
  const groups: { group: string; sections: ModuleSection[] }[] = [];
  for (const section of sections) {
    const known = groups.find(g => g.group === section.group);
    if (known) known.sections.push(section);
    else groups.push({ group: section.group, sections: [section] });
  }
  return groups;
};

/** A stable tab id for a group label. */
export const groupTabId = (group: string) => `module-${group.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

/** The screen's own address (origin and base path), so a module can build its return address. */
export const screenOrigin = () => `${window.location.origin}${BASE_PATH}`;

/** The query of a return address as plain values, limited like the server limits them. */
export const returnInput = (search: string): Record<string, string> => {
  const out: Record<string, string> = {};
  new URLSearchParams(search).forEach((value, key) => {
    if (/^[A-Za-z0-9_.-]{1,60}$/.test(key) && value.length <= 4096) out[key] = value;
  });
  return out;
};

/** Only https (or http on this machine) leaves as a redirect; anything else is ignored. */
export const safeRedirect = (url?: string | null): string | null => {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    return parsed.protocol === 'https:' || (parsed.protocol === 'http:' && local) ? parsed.toString() : null;
  } catch {
    return null;
  }
};

/** A cell as text: lists joined, missing values as a dash. */
export const cellText = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '—';
  if (Array.isArray(value)) return value.join(', ');
  return String(value);
};
