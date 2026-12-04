import type { Core } from 'cytoscape';

/**
 * Hides nodes without touching the layout: a display:none class makes cytoscape skip them and their edges but keep
 * their positions. Showing them again puts them back exactly where they were.
 */

export const GRAPH_HIDDEN_CLASS = 'apb-graph-hidden';

/** Stylesheet rule that makes the class effective (append after node/edge rules). */
export const graphHiddenStyle = { selector: `.${GRAPH_HIDDEN_CLASS}`, style: { display: 'none' } };

/** True when the node must not be drawn: hidden on its own or its type is switched off. */
export const isGraphNodeHidden = (
  id: string,
  group: string | undefined,
  hiddenGroups: ReadonlySet<string>,
  hiddenNodes: ReadonlySet<string>
): boolean => hiddenNodes.has(id) || (!!group && hiddenGroups.has(group));

/**
 * Apply the hidden state to every node of the instance (edges follow their
 * endpoints). `hiddenEdges`: edges switched off on their own (an outcome
 * filtered in the legend) - their nodes stay.
 */
export const applyGraphVisibility = (
  cy: Core,
  hiddenGroups: ReadonlySet<string>,
  hiddenNodes: ReadonlySet<string>,
  hiddenEdges?: ReadonlySet<string>
): void => {
  cy.batch(() => {
    cy.nodes().forEach((n) => {
      const group = String(n.data('group') || '');
      if (isGraphNodeHidden(n.id(), group, hiddenGroups, hiddenNodes)) n.addClass(GRAPH_HIDDEN_CLASS);
      else n.removeClass(GRAPH_HIDDEN_CLASS);
    });
    if (hiddenEdges && typeof (cy as any).edges === 'function') {
      cy.edges().forEach((e) => {
        if (hiddenEdges.has(e.id())) e.addClass(GRAPH_HIDDEN_CLASS);
        else e.removeClass(GRAPH_HIDDEN_CLASS);
      });
    }
  });
};
