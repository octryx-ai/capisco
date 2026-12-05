import React from 'react';
import { ComponentType, ContainerComponent } from '../types';
import type { EventDefinition } from '../events/types';
import { WidgetBoundary } from '../components/canvas/WidgetBoundary';
import { CrossFilterMarker } from '../crossfilter/CrossFilterMarker';
import { ChartNotesContext, notesShown } from '../viz/chartNotes';
import type { TFunc } from '../../utils/translateFunction';

// The interface of a component module
export interface ComponentModule {
  type: string;
  icon: React.ReactNode;
  label: string;
  category: string;
  // Komponenten-Funktionen
  render: (props: ComponentRenderProps) => JSX.Element;
  renderProperties: (props: ComponentPropertiesProps) => JSX.Element;
  createNew: () => Partial<ContainerComponent>;
  // Event definitions (optional)
  availableEvents?: EventDefinition[];
  /**
   * Properties holding per-item templates the widget resolves itself (e.g.
   * aggrid rowActions with a per-row {{row.x}} visibleWhen). The page-level
   * binding pass in the viewer leaves them untouched.
   */
  templateProperties?: string[];
  /**
   * The properties panel is built from PropSections (components/props) and
   * places the frame's title field itself with <PropTitleSlot/>. Without it the
   * frame wraps the panel in one "Settings" section with the title on top.
   */
  sectionedProperties?: boolean;
  /** How the frame presents the field that edits component.content for this widget. */
  contentField?: ContentFieldOptions;
  /** The widget can print an automatic summary line under its title (properties.showSummary, off by default). */
  autoSummary?: boolean;
  /** The widget prints notes under its drawing (truncation, skipped rows, hints) that properties.showNotes moves away. */
  chartNotes?: boolean;
}

/**
 * The frame owns the one field that edits component.content. A widget only
 * says how it should look: label, multi-line editing and binding autocomplete.
 */
export interface ContentFieldOptions {
  /**
   * Label, hint and placeholder, translated with the panel's t. A function of
   * t with literal keys, so the i18n seed check can still trace every key.
   */
  texts?: (t: TFunc) => { label: string; hint?: string; placeholder?: string };
  multiline?: boolean;
  rows?: number;
  /** {{ }} autocomplete and live preview (BindingInput). */
  binding?: boolean;
  /** Source text (HTML, templates): monospace. */
  code?: boolean;
}

/** The usual widget header title ("t:key" allowed). */
export const WIDGET_TITLE_FIELD: ContentFieldOptions = {
  texts: t => ({ label: t('props.common.widgetTitle', { defaultValue: 'Title (widget header, "t:key" for i18n)' }) })
};

// Standard props for the render function
export interface ComponentRenderProps {
  component: ContainerComponent;
  editMode: boolean;
  pageId?: number;
  onClick?: () => void;
  onCopyComponent?: (component: ContainerComponent, containerId: string) => void;
  onDeleteComponent?: (componentId: string, containerId: string) => void;
  containerId?: string;
  onOpenSettings?: (component: ContainerComponent, containerId: string) => void;
}

// Standard props for the properties render function
export interface ComponentPropertiesProps {
  component: ContainerComponent;
  containerId: string;
  onUpdateComponent: (componentId: string, containerId: string, updates: Partial<ContainerComponent>) => void;
  datasets?: any[];
  dataSources?: any[];
}

// Registry of all available components
const componentRegistry: Record<string, ComponentModule> = {};

// Register a module
//
// On registration, render() is wrapped in an error boundary (see
// WidgetBoundary). Here and not at the call sites: there are eight of those
// (the various containers, preview, editor), and a forgotten one would be
// exactly where the page later stays white.
export function registerModule(module: ComponentModule) {
  const original = module.render;
  componentRegistry[module.type] = {
    ...module,
    // Next to it, the page cross-filter sign of the tile (renders nothing unless the page cross-filters).
    render: (props) => React.createElement(
      React.Fragment,
      null,
      React.createElement(
        WidgetBoundary,
        { tileType: module.label || module.type },
        React.createElement(ChartNotesContext.Provider, { value: notesShown(props.component.properties) }, original(props))
      ),
      props.editMode ? null : React.createElement(CrossFilterMarker, {
        componentId: props.component.id,
        queryName: typeof props.component.properties?.queryName === 'string' ? props.component.properties.queryName : undefined
      })
    )
  };
}

// Helper functions for accessing the registry
export function getComponentModule(type: string): ComponentModule | undefined {
  return componentRegistry[type];
}

/**
 * All registered modules together with their shape. For the documentation page: it reads the options from
 * {@code createNew()} instead of listing them in prose.
 */
export function getAllComponentModules(): ComponentModule[] {
  return Object.values(componentRegistry);
}

export function getAllComponentTypes(): ComponentType[] {
  return Object.values(componentRegistry).map(module => ({
    type: module.type,
    icon: module.icon,
    label: module.label,
    category: module.category
  }));
}

// Initialise the registry - the modules fill it in later.
// This function is called from index.ts
export function initializeRegistry(modules: ComponentModule[]) {
  modules.forEach(registerModule);
}

/** For widgets that do not show component.content: it only names the widget's detail group. */
export const INTERNAL_TITLE_FIELD: ContentFieldOptions = {
  texts: t => ({
    label: t('props.panel.internalTitle', { defaultValue: 'Internal title' }),
    hint: t('props.panel.internalTitleHint', { defaultValue: 'Not shown on the tile; used as the title of its detail group when none is set.' })
  })
};
