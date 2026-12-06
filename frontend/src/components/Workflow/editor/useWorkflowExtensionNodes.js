import { useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';

let cached = null;

/** The node types the core and modules register (graph type "extensionNode"), loaded once per page load. */
export default function useWorkflowExtensionNodes() {
  const { getBackendUrl, getApiHeaders } = useAuth();
  const [nodes, setNodes] = useState(Array.isArray(cached) ? cached : []);
  useEffect(() => {
    if (Array.isArray(cached)) return undefined;
    let alive = true;
    fetch(`${getBackendUrl()}/api/workflow-extensions/nodes`, { headers: { ...getApiHeaders() } })
      .then(r => (r.ok ? r.json() : []))
      .catch(() => [])
      .then(list => {
        cached = Array.isArray(list) ? list : [];
        if (alive) setNodes(cached);
      });
    return () => {
      alive = false;
    };
  }, [getBackendUrl, getApiHeaders]);
  return nodes;
}

/** Starting data of a dropped extension node: its type, label and declared defaults. */
export const extensionNodeData = definition => ({
  extensionType: definition.id,
  label: definition.label,
  requiredSettings: (definition.settings || []).filter(f => f.required && !f.defaultValue).map(f => f.name),
  configuration: Object.fromEntries((definition.settings || []).filter(f => f.defaultValue).map(f => [f.name, f.defaultValue]))
});
