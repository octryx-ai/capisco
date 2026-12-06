import React, { Suspense, lazy, useMemo } from 'react';
import { RowBindingContext } from '../../utils/rowContext';
import type { ContainerComponent } from '../../types/component';

interface GraphNodeWorkflowActionProps {
  id: string;
  label: string;
  icon?: string;
  workflow: Record<string, any>;
  refreshQueries?: boolean;
  row: Record<string, unknown>;
}

// Loaded with the first card that runs a workflow: the graph stays free of the button's dependencies
const ButtonComponent = lazy(() => import('../button/ButtonComponent').then(m => ({ default: m.ButtonComponent })));

/** The workflow trigger of a button with the node's row as its input (selectedRow unless inputVariableName says otherwise). */
export const nodeWorkflowTrigger = (workflow: Record<string, any>, row: Record<string, unknown>): Record<string, any> => {
  let extra: Record<string, unknown> = {};
  try {
    const raw = typeof workflow.additionalPayload === 'string' ? JSON.parse(workflow.additionalPayload || '{}') : workflow.additionalPayload;
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) extra = raw;
  } catch {
    extra = {};
  }
  const key = String(workflow.inputVariableName || 'selectedRow');
  return { ...workflow, allowMultiSelect: false, requiresSelection: false, additionalPayload: JSON.stringify({ ...extra, [key]: row }) };
};

/** A node card action that runs a workflow: the page's own button, so dialogs, approvals and results behave the same. */
export const GraphNodeWorkflowAction: React.FC<GraphNodeWorkflowActionProps> = ({ id, label, icon, workflow, refreshQueries, row }) => {
  const component = useMemo<ContainerComponent>(
    () => ({
      id,
      type: 'button',
      content: label,
      properties: {
        mainAction: nodeWorkflowTrigger(workflow, row),
        style: { variant: 'secondary', size: 'sm', ...(icon ? { icon, iconPosition: 'left' } : {}) },
        ...(refreshQueries ? { refreshQueries: true } : {})
      }
    }),
    [id, label, icon, workflow, refreshQueries, row]
  );
  return (
    <RowBindingContext.Provider value={row as Record<string, any>}>
      <Suspense fallback={null}>
        <ButtonComponent component={component} editMode={false} />
      </Suspense>
    </RowBindingContext.Provider>
  );
};
