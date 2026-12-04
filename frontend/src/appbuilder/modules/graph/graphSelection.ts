import type { GraphNode } from './graphModel';

export function graphNodeSelection(node: GraphNode, evidenceMode: boolean) {
  return { ...(evidenceMode ? {} : node.data), nodeId:node.id, nodeLabel:node.label, nodeGroup:node.group, degree:node.degree, selectionKind:'node' };
}

/** Separate record namespace; never replace the page's primary row selection. */
export function graphSelectionScope(componentId: string, name: string, target: Window = window, events: Document = document) {
  let selected: Record<string, unknown> | null = null;
  const valid = /^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(name);
  const notify = (row: Record<string, unknown> | null) => events.dispatchEvent(new CustomEvent('appbuilder-record-selected',
    { detail: { source: name, data: row, componentId } }));
  return {
    select(row: Record<string, unknown>) {
      if (!valid) return;
      const bag = (target as any).appBuilderRecordSelections ||= Object.create(null);
      bag[name] = row;
      selected = row;
      notify(row);
    },
    clear() {
      const bag = (target as any).appBuilderRecordSelections;
      if (valid && selected && bag?.[name] === selected) {
        delete bag[name];
        selected = null;
        notify(null);
      }
    }
  };
}
