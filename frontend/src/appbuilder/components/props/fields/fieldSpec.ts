import type React from 'react';

/** The widget's stored properties as the spec sees them. */
export type Props = Record<string, any>;

export interface Option { value: string; label: string }

interface Base {
  /** Shown only when this returns true (e.g. "only with a series field"). */
  when?: (props: Props) => boolean;
}

interface Labelled extends Base {
  /** The property written, e.g. "sourceField". */
  key: string;
  label: string;
  hint?: React.ReactNode;
}

/**
 * Text-like controls. They write the typed text unchanged (string), which is
 * what the legacy panels stored - also for numbers, unless numberAs says otherwise.
 */
export interface TextItem extends Labelled {
  kind?: 'text' | 'number' | 'textarea' | 'code';
  placeholder?: string;
  unit?: string;
  min?: number; max?: number; step?: number;
  rows?: number;
  disabled?: (props: Props) => boolean;
  /** number: store Number(text) instead of the text (empty stays ''). */
  numberAs?: 'string' | 'number';
  /** Value shown while the property is unset (and written as is) - legacy `value={p.x || 'default'}`. */
  fallback?: string | number;
  /** HTML datalist id for suggestions. */
  list?: string;
}

export interface ChoiceItem extends Labelled {
  kind: 'select' | 'segmented';
  options: Option[];
  /** Selected while the property is unset - legacy `value={p.x || 'default'}`. */
  fallback?: string;
}

export interface ToggleItem extends Labelled {
  kind: 'toggle';
  /** On while unset (legacy `p.x !== 'false'`). */
  defaultOn?: boolean;
  /** Write booleans instead of the usual 'true'/'false' strings. */
  boolean?: boolean;
  /** Custom reading of the stored value (overrides defaultOn). */
  checked?: (value: unknown) => boolean;
}

export interface ColorItem extends Labelled {
  kind: 'color';
  fallback?: string;
  placeholder?: string;
  resettable?: boolean;
}

export interface RowItem extends Base { kind: 'row'; cols?: 2 | 3 | 4; items: FieldItem[] }
export interface GroupItem extends Base { kind: 'group'; title: string; items: FieldItem[] }
export interface NoteItem extends Base { kind: 'note'; text: React.ReactNode; tone?: 'muted' | 'warn' }
/** A widget-specific editor inside a spec; `set` writes one property like the spec's own fields. */
export interface CustomItem extends Base { kind: 'custom'; render: (props: Props, set: (key: string, value: unknown) => void) => React.ReactNode }

export type FieldItem = TextItem | ChoiceItem | ToggleItem | ColorItem | RowItem | GroupItem | NoteItem | CustomItem;

export const isOnValue = (item: ToggleItem, value: unknown): boolean =>
  item.checked ? item.checked(value) : item.defaultOn ? value !== false && value !== 'false' : value === true || value === 'true';

/** Every field item (rows and groups flattened), visible or not. */
export const flatten = (items: FieldItem[]): FieldItem[] =>
  items.flatMap(item => item.kind === 'row' || item.kind === 'group' ? flatten(item.items) : [item]);

/** The property keys a spec writes - for tests and the written-keys check. */
export const writtenKeys = (items: FieldItem[]): string[] =>
  flatten(items).flatMap(item => 'key' in item ? [item.key] : []);
