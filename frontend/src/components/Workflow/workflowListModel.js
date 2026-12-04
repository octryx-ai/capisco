/** Workflows matching the status filter ('all' | 'active' | 'inactive') and the search text. */
export const filterWorkflows = (workflows, searchQuery, statusFilter) => {
  const q = searchQuery.trim().toLowerCase();
  return (workflows || []).filter((wf) => {
    if (statusFilter === 'active' && !wf.active) return false;
    if (statusFilter === 'inactive' && wf.active) return false;
    if (!q) return true;
    return (
      String(wf.name || '').toLowerCase().includes(q) ||
      String(wf.description || '').toLowerCase().includes(q) ||
      String(wf.entryPoint || '').toLowerCase().includes(q)
    );
  });
};

/** A short local date, or a dash for missing, invalid or placeholder (pre-1980) dates. */
export const formatWorkflowDate = (dateString) => {
  if (!dateString) return '–';
  const date = new Date(dateString);
  return Number.isNaN(date.getTime()) || date.getFullYear() < 1980 ? '–' : date.toLocaleDateString();
};

/** The JSON document a workflow is exported as. */
export const buildWorkflowExport = (workflow, workflowDetails, exportedAt, exportedFrom) => ({
  name: workflow.name,
  description: workflow.description,
  entryPoint: workflow.entryPoint,
  nodes: workflowDetails.nodes || [],
  edges: workflowDetails.edges || [],
  version: workflow.version,
  exportedAt,
  exportedFrom
});

/** File name of an exported workflow, e.g. "workflow_order_intake.json". */
export const workflowExportFileName = (name) => `workflow_${name.replace(/\s+/g, '_').toLowerCase()}.json`;
