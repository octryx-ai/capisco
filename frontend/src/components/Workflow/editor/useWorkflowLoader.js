import { useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import WorkflowService from '../../../services/WorkflowService';
import { arrange } from '../layout';
import { applyValidationToNode } from './nodeValidation';

/** Loads the workflow being edited, and a chosen version of it, onto the canvas. */
export default function useWorkflowLoader(s, { workflowId, getBackendUrl, getApiHeaders, translate, confirm, handleNodeDelete, handleNodeChange }) {
  const {
    setNodes, setEdges, setWorkflowData, setIsLoading, setUnsavedChanges, unsavedChanges,
    setActiveTab, setShowVersionHistory
  } = s;
  const dataLoadedRef = useRef(false);
  const workflowServiceRef = useRef(null);

  const openEditor = (nid, type) => {
    if (type === 'expression') setActiveTab(`expr:${nid}`);
    if (type === 'decisionTable') setActiveTab(`decision:${nid}`);
  };

  useEffect(() => {
    if (!workflowServiceRef.current) {
      workflowServiceRef.current = new WorkflowService(getBackendUrl, getApiHeaders);
    }
  }, [getBackendUrl, getApiHeaders]);

  const loadWorkflowData = async () => {
    if (!workflowId) return;

    setIsLoading(true);
    try {
      const workflow = await workflowServiceRef.current.getWorkflow(workflowId);
      setWorkflowData({
        id: workflow.id,
        name: workflow.name,
        description: workflow.description,
        entryPoint: workflow.entryPoint || 'startEvent',
        executionKind: workflow.executionKind || 'USER',
        stages: workflow.stages || '',
        active: workflow.active || false,
        workspaceId: workflow.workspaceId ?? null,
        assignedWorkspaceIds: workflow.assignedWorkspaceIds || [],
      });

      if (workflow.data && workflow.data.nodes) {
        const nodesWithHandlers = workflow.data.nodes.map(node => ({
          ...node,
          data: {
            ...node.data,
            onDelete: handleNodeDelete,
            onNodeChange: handleNodeChange,
            onOpenEditor: openEditor
          }
        }));
        setNodes(nodesWithHandlers);
      }

      if (workflow.data && workflow.data.edges) {
        setEdges(workflow.data.edges);
      }

      setUnsavedChanges(false);
    } catch (error) {
      console.error('Error loading workflow data:', error);
      toast.error(translate('componentProps.workflow.errors.loadFailed', 'Failed to load workflow'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (workflowId && !dataLoadedRef.current) {
      loadWorkflowData();
      dataLoadedRef.current = true;
    }
  }, [workflowId]);

  useEffect(() => {
    return () => {
      dataLoadedRef.current = false;
    };
  }, [workflowId]);

  const workflowService = new WorkflowService(getBackendUrl, getApiHeaders);

  useEffect(() => {
    if (workflowId) {
      fetchWorkflowData();
    }
  }, [workflowId]);

  const fetchWorkflowData = async () => {
    setIsLoading(true);
    try {
      const workflow = await workflowService.getWorkflow(workflowId);

      setWorkflowData({
        name: workflow.name,
        description: workflow.description,
        entryPoint: workflow.entryPoint || 'startEvent',
        executionKind: workflow.executionKind || 'USER',
        stages: workflow.stages || '',
        active: workflow.active,
        version: workflow.version,
        draftVersion: workflow.draftVersion,
        createdAt: workflow.createdAt,
        updatedAt: workflow.updatedAt,
        workspaceId: workflow.workspaceId ?? null,
        assignedWorkspaceIds: workflow.assignedWorkspaceIds || []
      });

      // The draft when there is one, else (or when it cannot be loaded) the current version.
      let versionData;
      if (workflow.draftVersion) {
        try {
          versionData = await workflowService.getWorkflowDraft(workflowId);
        } catch (err) {
          versionData = await workflowService.getCurrentWorkflowVersion(workflowId);
        }
      } else {
        versionData = await workflowService.getCurrentWorkflowVersion(workflowId);
      }

      if (versionData) {
        // Nodes created through the API may lack a position, which React Flow does not survive; they get a substitute.
        const nodesWithHandlers = (versionData.nodes || []).map((node, index) => applyValidationToNode({
          ...node,
          position: (node.position && typeof node.position.x === 'number' && typeof node.position.y === 'number')
            ? node.position
            : { x: 250, y: 100 + index * 140 },
          data: {
            ...node.data,
            onDelete: handleNodeDelete,
            onNodeChange: handleNodeChange,
            onOpenEditor: openEditor
          }
        }, translate));

        const loadedEdges = versionData.edges || [];
        const hasOverlap = nodesWithHandlers.some((a, i) =>
          nodesWithHandlers.some((b, j) =>
            j > i && Math.abs((a.position?.x || 0) - (b.position?.x || 0)) < 250 && Math.abs((a.position?.y || 0) - (b.position?.y || 0)) < 110
          )
        );
        setNodes(hasOverlap ? arrange(nodesWithHandlers, loadedEdges) : nodesWithHandlers);
        setEdges(loadedEdges);
      }
    } catch (err) {
      console.error("Error fetching workflow:", err);
      toast.error(translate('componentProps.workflow.editor.error.load', 'Failed to load workflow.'));
      setNodes([]);
      setEdges([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleVersionSelect = async (version) => {
    try {
      setIsLoading(true);
      setShowVersionHistory(false);

      if (unsavedChanges) {
        const confirmed = await confirm({ message: translate('componentProps.workflow.editor.unsavedChangesVersion',
          'Loading this version will discard unsaved changes. Continue?') });
        if (!confirmed) {
          setIsLoading(false);
          return;
        }
      }

      let versionData;
      if (version.isDraft) {
        versionData = await workflowService.getWorkflowDraft(workflowId);
      } else {
        versionData = await workflowService.getWorkflowVersion(workflowId, version.version);
      }

      const nodesWithHandlers = (versionData.nodes || []).map(node => ({
        ...node,
        data: {
          ...node.data,
          onDelete: handleNodeDelete
        }
      }));

      setNodes(nodesWithHandlers);
      setEdges(versionData.edges || []);
      setUnsavedChanges(false);

      toast.info(
        version.isDraft
          ? translate('componentProps.workflow.editor.loadedDraft', 'Loaded draft version')
          : translate('componentProps.workflow.editor.loadedVersion', 'Loaded version {version}').replace('{version}', version.version)
      );
    } catch (err) {
      console.error("Error loading workflow version:", err);
      toast.error(translate('componentProps.workflow.editor.error.loadVersion', 'Failed to load workflow version.'));
    } finally {
      setIsLoading(false);
    }
  };

  return { workflowService, fetchWorkflowData, handleVersionSelect };
}
