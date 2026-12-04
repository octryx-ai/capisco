import { Container, ContainerComponent } from '../types';
import { translate } from './translate';

/**
 * The page IS the JSON: the editor works on the loaded document and never rebuilds it on save.
 * Only the sections the editor edits are replaced, so unknown keys (like `settings.canvasMaxWidth` once) survive.
 */

/** Sections of the document the editor owns and may replace. */
export interface LayoutSections {
  containers: Container[];
  queries?: unknown[];
  settings?: Record<string, string>;
}

/**
 * Puts the edited sections back into the loaded document; all other keys stay verbatim and in place.
 * Empty sections are not invented, so a document without `queries` stays without it.
 */
export const composeLayout = (
  base: Record<string, unknown> | null | undefined,
  sections: LayoutSections
): Record<string, unknown> => {
  const document: Record<string, unknown> = { ...(base || {}) };

  document.containers = sections.containers;

  const queries = sections.queries;
  if ((queries && queries.length > 0) || 'queries' in document) {
    document.queries = queries || [];
  }

  const settings = sections.settings;
  if ((settings && Object.keys(settings).length > 0) || 'settings' in document) {
    document.settings = settings || {};
  }

  return document;
};

/**
 * Produces the JSON that gets saved - and the code view shows the same JSON.
 * The two must not drift apart, otherwise the editor shows
 * something other than what it writes.
 */
export const generateLayoutJson = (
  base: Record<string, unknown> | null | undefined,
  sections: LayoutSections
): string => {
  try {
    return JSON.stringify(composeLayout(base, sections), null, 2);
  } catch (error) {
    console.error('Error generating layout:', error);
    return translate('editor.layoutGenerateFailed', 'Error generating layout');
  }
};

/**
 * Creates a new component with default values
 */
export const createNewComponent = (type: string, containerId: string): ContainerComponent => {
  return {
    id: `${type}-${Date.now()}`,
    type,
    content: `Neues ${type}`,
    properties: {}
  };
};

/**
 * Creates a new container without snap/compact/docking settings.
 * Defaults live where they are read (utils/containerDefaults), so they are not frozen into the document.
 */
export const createNewContainer = (): Container => {
  return {
    id: `container-${Date.now()}`,
    type: 'container',
    layout: 'full',
    components: []
  };
};
