import React from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate } from 'react-router-dom';
import 'reactflow/dist/style.css';
import './workflowStudio.css';

import NodeSidebar from './NodeSidebar';
import { extensionNodeData } from './editor/useWorkflowExtensionNodes';
import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmContext';
import WorkflowHeader from './WorkflowHeader';
import WorkflowVersionControl from './WorkflowVersionControl';
import WorkflowTestPanel from './WorkflowTestPanel';
import ScriptSelectionModal from './ScriptSelectionModal';
import useEditorState from './editor/useEditorState';
import useEditorLookups from './editor/useEditorLookups';
import useGraphHandlers from './editor/useGraphHandlers';
import useWorkflowLoader from './editor/useWorkflowLoader';
import useWorkflowActions from './editor/useWorkflowActions';
import useNodeTests from './editor/useNodeTests';
import WorkflowCanvas from './editor/WorkflowCanvas';
import NodeInspector from './editor/NodeInspector';
import EdgeInspector from './editor/EdgeInspector';
import AvailableInField from '../WorkspaceOwnership/AvailableInField';

/** The workflow studio: node palette, graph canvas and the inspector of the selected node or connection. */
const WorkflowEditor = () => {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { workflowId } = useParams();
  const navigate = useNavigate();
  const { translate } = useDynamicTranslation('componentWorkflow');
  const { getBackendUrl, getApiHeaders } = useAuth();

  const s = useEditorState();
  const env = { workflowId, getBackendUrl, getApiHeaders, translate, confirm };
  useEditorLookups(s, env);
  const graph = useGraphHandlers(s, env);
  const loader = useWorkflowLoader(s, {
    ...env, handleNodeDelete: graph.handleNodeDelete, handleNodeChange: graph.handleNodeChange
  });
  const actions = useWorkflowActions(s, {
    ...env, navigate, workflowService: loader.workflowService, fetchWorkflowData: loader.fetchWorkflowData,
    handleNodeDelete: graph.handleNodeDelete, onEdgeDelete: graph.onEdgeDelete
  });
  const tests = useNodeTests(s, env);
  const ctx = { ...s, ...graph, ...actions, ...tests, t, translate, workflowId };

  const {
    workflowData, isSaving, isPublishing, nodes, edges, sidebarCollapsed, setSidebarCollapsed,
    selectedNode, selectedEdge, setSelectedEdge, showTestPanel, setShowTestPanel, showVersionHistory,
    setShowVersionHistory, isScriptSelectModalOpen, setIsScriptSelectModalOpen, setLastExecPath, setLastPerf
  } = s;
  const { handleNodeChange } = graph;

  return (
    <div className="wf-studio">
      <WorkflowHeader
        workflow={workflowData}
        isSaving={isSaving}
        isPublishing={isPublishing}
        onSave={actions.handleSaveWorkflow}
        onPublish={actions.handlePublishWorkflow}
        onTest={() => setShowTestPanel(true)}
        onVersionHistoryClick={() => setShowVersionHistory(true)}
        onWorkflowDataChange={actions.handleWorkflowDataChange}
        onArrange={graph.handleArrangeNodes}
        nodeCount={nodes.length}
        edgeCount={edges.length}
      />
      <div className="own-bar">
        <AvailableInField workflowId={workflowId} workflow={workflowData}
          onDraftChange={actions.handleWorkflowDataChange} onSaved={loader.fetchWorkflowData} />
      </div>

      <div className="flex flex-1 overflow-hidden min-h-0">
        <NodeSidebar
          existingNodes={nodes}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          onAdd={(nodeType, extension) => graph.addNodeFromPalette(nodeType, extension ? extensionNodeData(extension) : null)}
          onDragStart={(event, nodeType, extension) => {
            event.dataTransfer.setData('application/reactflow', nodeType);
            if (extension) event.dataTransfer.setData('application/capisco-extension', JSON.stringify(extensionNodeData(extension)));
            event.dataTransfer.effectAllowed = 'move';
          }}
        />

        <WorkflowCanvas ctx={ctx} />

        {selectedNode && <NodeInspector ctx={ctx} />}

        {selectedEdge && (
          <EdgeInspector selectedEdge={selectedEdge} setSelectedEdge={setSelectedEdge} onEdgeDelete={graph.onEdgeDelete} />
        )}

        {showTestPanel && (
          <WorkflowTestPanel
            workflowId={workflowId}
            onClose={() => setShowTestPanel(false)}
            onResult={({ executionPath, performance }) => {
              setLastExecPath(executionPath || []);
              setLastPerf(performance || null);
            }}
          />
        )}
      </div>

      {isScriptSelectModalOpen && selectedNode && (
        <ScriptSelectionModal
          isOpen={isScriptSelectModalOpen}
          onClose={() => setIsScriptSelectModalOpen(false)}
          onSelectScript={(script) => {
            handleNodeChange(selectedNode?.id, {
              linkedScriptId: script.id,
              linkedScriptName: script.name,
              language: script.language,
              scriptContent: script.content
            });
            setIsScriptSelectModalOpen(false);
          }}
          currentScriptId={selectedNode?.data?.linkedScriptId}
        />
      )}

      {showVersionHistory && (
        <WorkflowVersionControl
          workflowId={workflowId}
          currentVersion={workflowData.version}
          draftVersion={workflowData.draftVersion}
          onClose={() => setShowVersionHistory(false)}
          onVersionSelect={loader.handleVersionSelect}
        />
      )}
    </div>
  );
};

export default WorkflowEditor;
