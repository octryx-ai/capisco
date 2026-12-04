import axios from 'axios';
import { toast } from 'react-toastify';

/** The expression test and the node save button of the inspector. */
export default function useNodeTests(s, { getBackendUrl, getApiHeaders }) {
  const { selectedNode, nodes, exprTestVarsJson, setExprTesting, setExprTestResult, setUnsavedChanges } = s;

  /** Runs the selected expression node through the backend's node test. */
  const handleTestExpression = async () => {
    if (!selectedNode || selectedNode.type !== 'expressionNode') return;
    setExprTesting(true);
    setExprTestResult(null);
    try {
      let vars = {};
      if (exprTestVarsJson && exprTestVarsJson.trim()) {
        try {
          vars = JSON.parse(exprTestVarsJson);
        } catch (e) {
          setExprTestResult({ success: false, error: 'Invalid JSON for variables' });
          setExprTesting(false);
          return;
        }
      }
      const resp = await axios.post(
        `${getBackendUrl()}/api/workflow/node-test`,
        {
          nodeType: 'expressionNode',
          configuration: { expression: selectedNode.data?.configuration?.expression || '' },
          variables: vars
        },
        { headers: getApiHeaders() }
      );
      setExprTestResult(resp.data);
    } catch (e) {
      setExprTestResult({ success: false, error: e.response?.data || e.message });
    } finally {
      setExprTesting(false);
    }
  };

  /** Marks the workflow as changed; the node itself is saved with the workflow. */
  const saveNodeConfiguration = async nodeId => {
    try {
      const node = nodes.find(n => n.id === nodeId);
      if (!node) {
        toast.error('Node not found');
        return;
      }
      setUnsavedChanges(true);
      toast.success('Node configuration saved. Remember to save the workflow!');
    } catch (error) {
      toast.error('Failed to save node configuration: ' + error.message);
    }
  };

  return { handleTestExpression, saveNodeConfiguration };
}
