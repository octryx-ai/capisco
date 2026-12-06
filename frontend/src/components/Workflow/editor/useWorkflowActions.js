import { useEffect } from 'react';
import { toast } from 'react-toastify';

/** Save and publish of the workflow, its properties, and the editor's keyboard shortcuts. */
export default function useWorkflowActions(s, deps) {
  const {
    workflowId, navigate, translate, confirm, workflowService, fetchWorkflowData,
    handleNodeDelete, onEdgeDelete
  } = deps;
  const {
    nodes, setNodes, edges, workflowData, setWorkflowData, unsavedChanges, setUnsavedChanges,
    isSaving, setIsSaving, setIsPublishing, selectedNode, selectedEdge
  } = s;

  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (unsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
        return '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [unsavedChanges]);

  useEffect(() => {
    document.title = workflowId
      ? `${translate('componentProps.workflow.editor.title.edit', 'Edit Workflow')}: ${workflowData.name}`
      : translate('componentProps.workflow.editor.title.create', 'Create Workflow');

    return () => {
      document.title = 'Capisco';
    };
  }, [workflowData.name, workflowId, translate]);

  /** Nodes without their delete handler, ready to be sent. */
  const nodesWithoutHandlers = () => nodes.map(node => ({
    ...node,
    data: {
      ...node.data,
      onDelete: undefined
    }
  }));

  const applySavedResponse = (response) => setWorkflowData(prev => ({
    ...prev,
    ...response,
    version: response.version,
    draftVersion: response.draftVersion,
    updatedAt: response.updatedAt
  }));

  const handleSaveWorkflow = async () => {
    if (!workflowData.name) {
      toast.error(translate('componentProps.workflow.editor.error.nameRequired', 'Workflow name is required.'));
      return;
    }

    const startNodeExists = nodes.some((node) => node.type === 'startNode');
    if (!startNodeExists) {
      toast.error(translate('componentProps.workflow.editor.error.noStartNode', 'Workflow must contain a start node.'));
      return;
    }

    setIsSaving(true);
    try {
      const saveData = {
        name: workflowData.name,
        description: workflowData.description,
        entryPoint: workflowData.entryPoint,
        executionKind: workflowData.executionKind,
        // Stages the workflow starts on (APP_STAGE); always sent, so saving keeps the marker.
        stages: workflowData.stages || null,
        active: workflowData.active,
        // Only read on create; the server checks the wish (see "Available in").
        workspaceId: workflowData.workspaceId ?? null,
        global: Boolean(workflowData.global),
        nodes: nodesWithoutHandlers(),
        edges: edges,
        comment: workflowId ? 'Updated workflow' : 'Initial workflow creation'
      };

      let response;
      if (workflowId) {
        response = await workflowService.updateWorkflow(workflowId, saveData);
        toast.success(translate('componentProps.workflow.editor.saveSuccess.update', 'Workflow updated successfully.'));
      } else {
        response = await workflowService.createWorkflow(saveData);
        if (saveData.global && workflowData.assignTo?.length) {
          await workflowService.assignWorkspaces(response.id, workflowData.assignTo);
        }
        toast.success(translate('componentProps.workflow.editor.saveSuccess.create', 'Workflow created successfully.'));
        navigate(`/workflows/${response.id}/edit`);
      }

      applySavedResponse(response);
      setUnsavedChanges(false);
    } catch (err) {
      console.error("Error saving workflow:", err);
      toast.error(translate('componentProps.workflow.editor.error.save', 'Failed to save workflow.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublishWorkflow = async () => {
    if (!workflowId || !workflowData.draftVersion) {
      toast.error(translate('componentProps.workflow.editor.error.noDraft', 'No draft version to publish.'));
      return;
    }

    if (unsavedChanges) {
      const saveFirst = await confirm({ message:
        translate('componentProps.workflow.editor.publishUnsaved', 'You have unsaved changes. Do you want to save before publishing?')
       });
      if (saveFirst) {
        await handleSaveWorkflow();
        if (isSaving) return;
      }
    }

    setIsPublishing(true);
    try {
      const response = await workflowService.publishDraft(workflowId, 'Published from editor');
      applySavedResponse(response);

      toast.success(translate('componentProps.workflow.editor.publishSuccess',
        'Draft successfully published as version {version}')
        .replace('{version}', workflowData.draftVersion));

      fetchWorkflowData();
    } catch (err) {
      console.error("Error publishing workflow:", err);
      toast.error(translate('componentProps.workflow.editor.error.publish', 'Failed to publish workflow.'));
    } finally {
      setIsPublishing(false);
    }
  };

  /** Changes one workflow property; a new entry point is copied onto the start nodes. */
  const handleWorkflowDataChange = (field, value) => {
    setWorkflowData(prev => ({
      ...prev,
      [field]: value
    }));
    setUnsavedChanges(true);

    if (field === 'entryPoint') {
      setNodes(nds => nds.map(node => {
        if (node.type === 'startNode') {
          return {
            ...node,
            data: {
              ...node.data,
              entryPoint: value
            }
          };
        }
        return node;
      }));
    }
  };

  // Delete removes the selected node or edge; Ctrl+S or Cmd+S saves.
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Delete' && selectedNode) {
        handleNodeDelete(selectedNode.id);
      }
      if (event.key === 'Delete' && selectedEdge) {
        onEdgeDelete(selectedEdge.id);
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 's') {
        event.preventDefault();
        handleSaveWorkflow();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedNode, selectedEdge, handleNodeDelete, onEdgeDelete, handleSaveWorkflow]);

  return {
    handleSaveWorkflow, handlePublishWorkflow, handleWorkflowDataChange
  };
}
