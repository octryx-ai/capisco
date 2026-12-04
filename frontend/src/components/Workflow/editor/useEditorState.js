import { useState, useRef } from 'react';
import { useNodesState, useEdgesState } from 'reactflow';

/** All state of the workflow editor, returned as one object for the editor's hooks and panels. */
export default function useEditorState() {
  const reactFlowWrapper = useRef(null);
  const [reactFlowInstance, setReactFlowInstance] = useState(null);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  // Data sources for the DataQuery and KeyValue node properties.
  const [availableDataSources, setAvailableDataSources] = useState([]);
  const [loadingDataSources, setLoadingDataSources] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [workflowData, setWorkflowData] = useState({
    name: '',
    description: '',
    entryPoint: 'startEvent',
    // A user workflow is the safe default: a new workflow does not read across all tenants by accident.
    executionKind: 'USER',
    active: false
  });
  const [unsavedChanges, setUnsavedChanges] = useState(false);
  const [selectedNode, setSelectedNode] = useState(null);
  const [selectedEdge, setSelectedEdge] = useState(null);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const [showTestPanel, setShowTestPanel] = useState(false);
  const [calendarList, setCalendarList] = useState([]);
  const [connectionList, setConnectionList] = useState([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isScriptSelectModalOpen, setIsScriptSelectModalOpen] = useState(false);
  const [availableRoles, setAvailableRoles] = useState([]);
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const [roleSearch, setRoleSearch] = useState('');
  const [deniedRoleDropdownOpen, setDeniedRoleDropdownOpen] = useState(false);
  const [deniedRoleSearch, setDeniedRoleSearch] = useState('');
  // Expression node test.
  const [exprTestVarsJson, setExprTestVarsJson] = useState('{}');
  const [exprTesting, setExprTesting] = useState(false);
  const [exprTestResult, setExprTestResult] = useState(null);
  const [activeTab, setActiveTab] = useState('graph');
  // Sample variables whose names the sub-editors offer.
  const [simVarsJson] = useState(`{\n  "number1": 50,\n  "number2": 100\n}`);
  const [lastExecPath, setLastExecPath] = useState([]);
  const [lastPerf, setLastPerf] = useState(null);
  const [expandedExec, setExpandedExec] = useState({});
  // Workflows offered for subflow selection.
  const [availableWorkflows, setAvailableWorkflows] = useState([]);
  const [workflowSearch, setWorkflowSearch] = useState('');
  // Role selection of the event node.
  const [roleQuery, setRoleQuery] = useState('');
  const [showRoleDropdown, setShowRoleDropdown] = useState(false);
  const [filteredRoles, setFilteredRoles] = useState([]);
  const [loadingRoles] = useState(false);

  return {
    reactFlowWrapper, reactFlowInstance, setReactFlowInstance,
    nodes, setNodes, onNodesChange, edges, setEdges, onEdgesChange,
    availableDataSources, setAvailableDataSources, loadingDataSources, setLoadingDataSources,
    isLoading, setIsLoading, isSaving, setIsSaving, isPublishing, setIsPublishing,
    workflowData, setWorkflowData, unsavedChanges, setUnsavedChanges,
    selectedNode, setSelectedNode, selectedEdge, setSelectedEdge,
    showVersionHistory, setShowVersionHistory, showTestPanel, setShowTestPanel,
    calendarList, setCalendarList, connectionList, setConnectionList,
    sidebarCollapsed, setSidebarCollapsed, isScriptSelectModalOpen, setIsScriptSelectModalOpen,
    availableRoles, setAvailableRoles, roleDropdownOpen, setRoleDropdownOpen, roleSearch, setRoleSearch,
    deniedRoleDropdownOpen, setDeniedRoleDropdownOpen, deniedRoleSearch, setDeniedRoleSearch,
    exprTestVarsJson, setExprTestVarsJson, exprTesting, setExprTesting, exprTestResult, setExprTestResult,
    activeTab, setActiveTab, simVarsJson,
    lastExecPath, setLastExecPath, lastPerf, setLastPerf, expandedExec, setExpandedExec,
    availableWorkflows, setAvailableWorkflows, workflowSearch, setWorkflowSearch,
    roleQuery, setRoleQuery, showRoleDropdown, setShowRoleDropdown, filteredRoles, setFilteredRoles, loadingRoles
  };
}
