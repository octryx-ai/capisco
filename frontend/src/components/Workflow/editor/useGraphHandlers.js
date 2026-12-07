import { useCallback, useEffect } from 'react';
import { toast } from 'react-toastify';
import { v4 as uuidv4 } from 'uuid';
import { arrange } from '../layout';
import { getEdgeStyle } from './flowConfig';
import { applyValidationToNode } from './nodeValidation';
import { applyNewNodeDefaults } from './newNodeDefaults';
import { paletteName } from '../NodeSidebar';

/** Canvas interaction: selection, node and edge changes, drop of new nodes, roles of the start node. */
export default function useGraphHandlers(s, { translate }) {
  const {
    reactFlowInstance, nodes, setNodes, edges, setEdges, workflowData, selectedNode, setSelectedNode,
    selectedEdge, setSelectedEdge, setUnsavedChanges, setRoleDropdownOpen, setActiveTab
  } = s;

  useEffect(() => {
    setEdges((eds) =>
      eds.map((edge) => ({
        ...edge,
        style: getEdgeStyle(edge, selectedEdge),
      }))
    );
  }, [selectedEdge, setEdges]);

  /** Updates the selected node's data with the given function and keeps the selection in step. */
  const updateSelectedNodeData = (dataUpdate) => {
    setNodes((nds) => nds.map((node) => {
      if (node.id !== selectedNode.id) return node;
      const updatedNode = { ...node, data: { ...node.data, ...dataUpdate(node), onDelete: node.data.onDelete } };
      setSelectedNode(updatedNode);
      return updatedNode;
    }));
  };

  const toggleRole = useCallback((role) => {
    if (!selectedNode) return;
    updateSelectedNodeData((node) => {
      const currentRoles = node.data.allowedRoles || [];
      return {
        allowedRoles: currentRoles.includes(role)
          ? currentRoles.filter(r => r !== role)
          : [...currentRoles, role]
      };
    });
    setUnsavedChanges(true);
  }, [selectedNode, setNodes]);

  const clearAllRoles = useCallback(() => {
    if (!selectedNode) return;
    updateSelectedNodeData(() => ({ allowedRoles: [] }));
    setRoleDropdownOpen(false);
    setUnsavedChanges(true);
  }, [selectedNode, setNodes]);

  const onNodeClick = useCallback((event, node) => {
    setSelectedNode(node);
    setSelectedEdge(null);
    setRoleDropdownOpen(false);
  }, []);

  const onEdgeClick = useCallback((event, edge) => {
    setSelectedEdge(edge);
    setSelectedNode(null);
  }, []);

  const onEdgeDelete = useCallback((edgeId) => {
    setEdges((eds) => eds.filter((edge) => edge.id !== edgeId));
    setSelectedEdge(null);
    setUnsavedChanges(true);
  }, [setEdges]);

  const onDragOver = useCallback((event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const handleNodeDelete = useCallback((nodeId) => {
    setNodes(nds => nds.filter(n => n.id !== nodeId));
    setEdges(eds => eds.filter(e => e.source !== nodeId && e.target !== nodeId));
    if (selectedNode && selectedNode.id === nodeId) {
      setSelectedNode(null);
    }
    setUnsavedChanges(true);
    toast.info(translate('componentProps.workflow.editor.nodeDeleted', 'Node deleted'));
  }, [selectedNode, setNodes, setEdges, translate]);

  const handleNodeChange = useCallback((nodeId, updatedData) => {
    setNodes((nds) => {
      const updatedNodes = nds.map((node) => {
        if (node.id === nodeId) {
          // The handlers are functions and survive every change of the data.
          const updatedNodeData = {
            ...node.data,
            ...updatedData,
            onDelete: node.data.onDelete,
            onNodeChange: node.data.onNodeChange,
            onOpenEditor: node.data.onOpenEditor
          };
          return applyValidationToNode({ ...node, data: updatedNodeData }, translate);
        }
        return node;
      });

      if (selectedNode && selectedNode.id === nodeId) {
        const updatedNode = updatedNodes.find(node => node.id === nodeId);
        setSelectedNode(updatedNode);
      }

      return updatedNodes;
    });

    setUnsavedChanges(true);
  }, [selectedNode]);

  const onDrop = useCallback(
    (event) => {
      event.preventDefault();

      const type = event.dataTransfer.getData('application/reactflow');
      if (!type) return;

      if (type === 'startNode') {
        const existingStartNode = nodes.find(node => node.type === 'startNode');
        if (existingStartNode) {
          toast.error(translate('componentProps.workflow.editor.error.multipleStartNodes', 'Only one Start node is allowed per workflow'));
          return;
        }
      }

      const position = reactFlowInstance.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      const newNode = {
        id: `${type}-${uuidv4().substring(0, 8)}`,
        type,
        position,
        data: {
          label: translate(`componentProps.workflow.sidebar.node.${type.replace('Node', '')}`, paletteName(type) || type.replace('Node', '')),
          onDelete: handleNodeDelete,
          onNodeChange: handleNodeChange
        },
      };
      applyNewNodeDefaults(newNode, type, { entryPoint: workflowData.entryPoint, setActiveTab });
      if (type === 'extensionNode') {
        try {
          Object.assign(newNode.data, JSON.parse(event.dataTransfer.getData('application/capisco-extension') || '{}'));
        } catch {
          return;
        }
      }

      setNodes((nds) => nds.concat(applyValidationToNode(newNode, translate)));
      setUnsavedChanges(true);
    },
    [reactFlowInstance, translate, workflowData.entryPoint, handleNodeDelete, nodes]
  );

  // Arranges the nodes along the edges; workflows built through the API otherwise carry overlapping positions.
  const handleArrangeNodes = useCallback(() => {
    setNodes((before) => arrange(before, edges));
  }, [edges, setNodes]);

  return {
    toggleRole, clearAllRoles, onNodeClick, onEdgeClick, onEdgeDelete, onDragOver,
    handleNodeDelete, handleNodeChange, onDrop, handleArrangeNodes
  };
}
