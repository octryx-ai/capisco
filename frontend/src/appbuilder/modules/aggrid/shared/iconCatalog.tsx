import React from 'react';
import type { IconType } from 'react-icons';
import * as LucideIcons from 'lucide-react';
import * as FaIcons from 'react-icons/fa';

export type IconRenderer = (props: { size?: number; color?: string }) => JSX.Element;

const adaptReactIcon = (Icon: IconType | React.ComponentType<any>): IconRenderer =>
  (props) => React.createElement(Icon as React.ComponentType<any>, props);

const isValidExport = (name: string, component: unknown) => {
  if (!component || (typeof component !== 'function' && !(typeof component === 'object' && ('$$typeof' in component)))) return false;
  if (!name) return false;
  if (name === 'createLucideIcon' || name === 'default' || name === 'IconContext') return false;
  const first = name.charAt(0);
  return first === first.toUpperCase();
};

const lucideEntries = Object.entries(LucideIcons)
  .filter(([name, component]) => isValidExport(name, component))
  .map(([name, component]) => ({
    value: name,
    label: `${name} (Lucide)`,
    renderer: adaptReactIcon(component as React.ComponentType<any>)
  }));

const faEntries = Object.entries(FaIcons)
  .filter(([name, component]) => isValidExport(name, component))
  .map(([name, component]) => ({
    value: name,
    label: `${name} (React Icons)`,
    renderer: adaptReactIcon(component as IconType)
  }));

const allEntries = [...lucideEntries, ...faEntries];

export const ICON_CATALOG: Record<string, IconRenderer> = allEntries.reduce((acc, entry) => {
  acc[entry.value] = entry.renderer;
  return acc;
}, {} as Record<string, IconRenderer>);

export const ICON_OPTIONS = allEntries.map(({ value, label }) => ({ value, label }));
