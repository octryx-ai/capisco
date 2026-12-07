import React, { useMemo, useState } from 'react';
import {
  Play,
  FileCode,
  Bell,
  Clock,
  ExternalLink,
  GitMerge,
  CheckCircle,
  Workflow,
  Webhook,
  Infinity,
  Shield,
  MessageSquare,
  Sigma,
  ChevronsLeft,
  ChevronsRight,
  RefreshCw,
  Undo2,
  Fingerprint,
  Layers,
  Save,
  ArrowLeftRight,
  Lock,
  Search,
  X,
  ChevronDown,
  ChevronRight
} from 'lucide-react';

import useDynamicTranslation from '../../hooks/useDynamicTranslation';
import ExtensionPaletteGroup, { extensionMatches } from './ExtensionPaletteGroup';
import useWorkflowExtensionNodes from './editor/useWorkflowExtensionNodes';
import { Database, Plug, Building2, ListPlus } from 'lucide-react';
import { Box } from 'lucide-react';
import { Grid } from 'lucide-react';
import { BarChart3, Merge, Shield as ShieldIcon } from 'lucide-react';

// Node type definitions with icons and descriptions
const nodeTypes = [
  {
    type: 'startNode',
    name: 'Start',
    description: 'Entry point for the workflow',
    icon: <Play className="text-node-flow-600" />,
    category: 'basic'
  },
  {
    type: 'decisionTableNode',
    name: 'Decision Table',
    description: 'Evaluate rules with inputs to outputs',
    icon: <Grid className="text-node-logic-600" />,
    category: 'advanced'
  },
  {
    type: 'expressionNode',
    name: 'Expression',
    description: 'Evaluate expressions with variables',
    icon: <Sigma className="text-node-data-600" />,
    category: 'advanced'
  },
  {
    type: 'conditionalNode',
    name: 'Condition',
    description: 'Branch based on a condition',
    icon: <GitMerge className="text-node-flow-600" />,
    category: 'flow'
  },
  {
    type: 'authorizationNode',
    name: 'Authorization',
    description: 'Check user roles and permissions',
    icon: <Shield className="text-node-people-600" />,
    category: 'security'
  },
  {
    type: 'responseNode',
    name: 'Response',
    description: 'Format and return workflow response',
    icon: <MessageSquare className="text-node-flow-600" />,
    category: 'basic'
  },
  {
    type: 'scriptNode',
    name: 'Script',
    description: 'Run a registered script: it reads the run\'s variables as input and answers with return { ... } or output',
    icon: <FileCode className="text-node-logic-600" />,
    category: 'advanced'
  },
  {
    type: 'approvalNode',
    name: 'Approval',
    description: 'Wait for user approval',
    icon: <CheckCircle className="text-node-people-600" />,
    category: 'flow'
  },
  {
    // Deadlines in WORKING DAYS. "Within two days" does not mean Friday
    // plus two equals Sunday; public holidays live in the working calendar, not in the
    // workflow - whoever maintains them is not a developer.
    type: 'deadlineNode',
    name: 'Deadline',
    description: 'Working-day deadlines from a business calendar (due date, days between, overdue)',
    icon: <Clock className="text-node-control-600" />,
    category: 'flow'
  },
  {
    // Several paths at once. Every branch works on its own copy of the
    // variables - otherwise the result depends on which branch
    // happens to finish last.
    type: 'parallelNode',
    name: 'Parallel',
    description: 'Run branches at the same time and continue when all are done',
    icon: <GitMerge className="text-node-flow-600" />,
    category: 'flow'
  },
  {
    // Wait for an external event, with a deadline. The workflow pauses and
    // continues at the "event" or "timeout" exit - without it you would have to
    // cut longer operations into separate workflows.
    type: 'waitForEventNode',
    name: 'Wait for Event',
    description: 'Pause until an event arrives (matched by key) or the deadline passes',
    icon: <Clock className="text-node-control-600" />,
    category: 'flow'
  },
  {
    // Business-level evidence. Unlike the technical access log it holds
    // down WHAT happened in business terms - and if the entry fails, the workflow
    // rather than continuing with nothing recorded.
    type: 'auditNode',
    name: 'Audit Record',
    description: 'Record who changed which object - tamper-evident, required for evidence',
    icon: <Shield className="text-node-control-600" />,
    category: 'integration'
  },
  {
    // The one node for calls to other servers.
    type: 'httpRequestNode',
    name: 'HTTP Request',
    description: 'Call another server (REST/HTTP), optionally via a managed service connection',
    icon: <Webhook className="text-node-io-600" />,
    category: 'integration'
  },
  {
    type: 'subflowNode',
    name: 'Subflow',
    description: 'Execute another workflow',
    icon: <Workflow className="text-node-flow-600" />,
    category: 'advanced'
  },
  {
    type: 'timerNode',
    name: 'Timer',
    description: 'Wait for a specified time',
    icon: <Clock className="text-node-control-600" />,
    category: 'basic'
  },
  {
    type: 'eventNode',
    name: 'Event',
    description: 'Trigger or wait for an event',
    icon: <Bell className="text-node-io-600" />,
    category: 'flow'
  },
  {
    type: 'dataQueryNode',
    name: 'Data Query',
    description: 'Execute SQL via a datasource',
    icon: <Database className="text-node-data-600" />,
    category: 'integration'
  },
  {
    type: 'keyValueNode',
    name: 'Key-Value Read',
    description: 'Read data from Redis/DynamoDB',
    icon: <Box className="text-node-data-600" />,
    category: 'integration'
  },
  {
    type: 'dataTransformNode',
    name: 'Transform',
    description: 'Transform data with mappings/formulas',
    icon: <RefreshCw className="text-node-data-600" />,
    category: 'advanced'
  },
  {
    type: 'aggregatorNode',
    name: 'Aggregator',
    description: 'Aggregate data (sum/avg/count)',
    icon: <BarChart3 className="text-node-data-600" />,
    category: 'advanced'
  },
  {
    type: 'functionNode',
    name: 'Function',
    description: 'String/regex utilities',
    icon: <Sigma className="text-node-logic-600" />,
    category: 'advanced'
  },
  {
    type: 'joinNode',
    name: 'Join',
    description: 'Join streams on keys',
    icon: <Merge className="text-node-flow-600" />,
    category: 'advanced'
  },
  {
    type: 'validationNode',
    name: 'Validation',
    description: 'Validate data with rules',
    icon: <ShieldIcon className="text-node-logic-600" />,
    category: 'advanced'
  },
  {
    type: 'loopNode',
    name: 'Loop',
    description: 'Repeat a sequence of steps',
    icon: <Infinity className="text-node-flow-600" />,
    category: 'flow'
  },
  {
    type: 'queueNode',
    name: 'Queue',
    description: 'Send a message to Kafka, ActiveMQ or SQS',
    icon: <ExternalLink className="text-node-io-600" />,
    category: 'integration'
  },
  {
    type: 'errorHandlerNode',
    name: 'Error Handler',
    description: 'Catch errors and route handled/unhandled paths',
    icon: <RefreshCw className="text-node-control-600" />,
    category: 'flow'
  },
  {
    type: 'compensationNode',
    name: 'Cleanup',
    description: 'Register a cleanup action that always runs at the end, even after a failure',
    icon: <Undo2 className="text-node-control-600" />,
    category: 'flow'
  },
  {
    type: 'idempotencyNode',
    name: 'Process once',
    description: 'Let each case pass only once - repeats leave via the duplicate path',
    icon: <Fingerprint className="text-node-control-600" />,
    category: 'flow'
  },
  {
    type: 'lockNode',
    name: 'Lock key',
    description: 'Hold a key exclusively for this run - waits if taken, releases at the end',
    icon: <Lock className="text-node-control-600" />,
    category: 'flow'
  },
  {
    type: 'batchNode',
    name: 'Batch',
    description: 'Process large amounts page by page, with progress and a resume point',
    icon: <Layers className="text-node-control-600" />,
    category: 'flow'
  },
  {
    type: 'upsertNode',
    name: 'Insert or update',
    description: 'Write a record without checking first whether it already exists',
    icon: <Save className="text-node-data-600" />,
    category: 'advanced'
  },
  {
    type: 'connectorNode',
    name: 'Connector',
    description: 'Run a configured connector operation (read or write) with the rights of the user the run acts for; after an approval that is the user who started it',
    icon: <Plug className="text-node-data-600" />,
    category: 'advanced'
  },
  {
    type: 'tenantPropertyNode',
    name: 'Tenant property',
    description: 'Set or clear one property of a tenant or alias, checked and audited like tenant management (admins only)',
    icon: <Building2 className="text-node-data-600" />,
    category: 'advanced'
  },
  {
    type: 'listEntryNode',
    name: 'List entry',
    description: 'Add, change or end an entry of a List Manager list, as the person the run acts for',
    icon: <ListPlus className="text-node-data-600" />,
    category: 'advanced'
  },
  {
    type: 'mappingNode',
    name: 'Field mapping',
    description: 'Map fields from one data model to another, field by field',
    icon: <ArrowLeftRight className="text-node-data-600" />,
    category: 'advanced'
  }
];

// Group node types by category
const groupNodesByCategory = nodes => {
  return nodes.reduce((acc, node) => {
    const category = node.category || 'other';
    if (!acc[category]) {
      acc[category] = [];
    }
    acc[category].push(node);
    return acc;
  }, {});
};

/** The palette name of a node type, e.g. 'Data Query' for dataQueryNode. */
export const paletteName = type => nodeTypes.find(n => n.type === type)?.name;

const NodeSidebar = ({ onDragStart, onAdd, existingNodes = [], collapsed = false, onToggleCollapse }) => {
  const { translate } = useDynamicTranslation();
  const [query, setQuery] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState({});

  const hasStartNode = existingNodes.some(node => node.type === 'startNode');

  const categoryNames = {
    basic: translate('componentProps.workflow.sidebar.category.basic', 'Basic Nodes'),
    security: translate('componentProps.workflow.sidebar.category.security', 'Security'),
    flow: translate('componentProps.workflow.sidebar.category.flow', 'Flow Control'),
    integration: translate('componentProps.workflow.sidebar.category.integration', 'Integration'),
    advanced: translate('componentProps.workflow.sidebar.category.advanced', 'Advanced'),
    other: translate('componentProps.workflow.sidebar.category.other', 'Other')
  };

  const categoryOrder = ['basic', 'flow', 'integration', 'security', 'advanced', 'other'];

  const filteredGrouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visible = q
      ? nodeTypes.filter(node => {
          const localizedName = translate(`componentProps.workflow.sidebar.node.${node.type.replace('Node', '')}`, node.name);
          const localizedDesc = translate(`componentProps.workflow.sidebar.node.${node.type.replace('Node', '')}.description`, node.description);
          return (
            localizedName.toLowerCase().includes(q) ||
            localizedDesc.toLowerCase().includes(q) ||
            node.name.toLowerCase().includes(q) ||
            node.type.toLowerCase().includes(q)
          );
        })
      : nodeTypes;
    return groupNodesByCategory(visible);
  }, [query, translate]);

  const toggleGroup = category => {
    setCollapsedGroups(prev => ({ ...prev, [category]: !prev[category] }));
  };

  const extensionNodes = useWorkflowExtensionNodes();
  const totalVisible = Object.values(filteredGrouped).reduce((sum, list) => sum + list.length, 0)
    + extensionMatches(extensionNodes, query).length;

  return (
    <aside className={`wf-palette${collapsed ? ' wf-palette--collapsed' : ''}`}>
      <div className="wf-palette__head">
        {!collapsed && (
          <div className="wf-palette__title">
            <span>{translate('componentProps.workflow.sidebar.title', 'Node Types')}</span>
            <span className="wf-badge">{totalVisible}</span>
          </div>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          className="wf-btn wf-btn--icon"
          title={collapsed ? translate('expand', 'Expand') : translate('collapse', 'Collapse')}
        >
          {collapsed ? <ChevronsRight size={14} /> : <ChevronsLeft size={14} />}
        </button>
      </div>

      {!collapsed && (
        <div className="wf-palette__search">
          <Search size={13} className="wf-palette__search-icon" aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={translate('actions.search', 'Search')}
            aria-label={translate('actions.search', 'Search')}
          />
          {query && (
            <button type="button" className="wf-palette__search-clear" onClick={() => setQuery('')} aria-label={translate('common.clear', 'Clear')}>
              <X size={12} />
            </button>
          )}
        </div>
      )}

      {!collapsed ? (
        <div className="wf-palette__scroll">
          {categoryOrder.map(category => {
            const nodesInCategory = filteredGrouped[category];
            if (!nodesInCategory || nodesInCategory.length === 0) return null;
            const isOpen = query.trim().length > 0 || !collapsedGroups[category];

            return (
              <div key={category} className="wf-palette__group">
                <button type="button" className="wf-palette__group-btn" aria-expanded={isOpen} onClick={() => toggleGroup(category)}>
                  <span className="wf-palette__group-label">
                    {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                    {categoryNames[category]}
                  </span>
                  <span className="wf-palette__group-count">{nodesInCategory.length}</span>
                </button>
                {isOpen && (
                  <div className="wf-palette__items">
                    {nodesInCategory.map(node => {
                      const isDisabled = node.type === 'startNode' && hasStartNode;
                      const label = translate(`componentProps.workflow.sidebar.node.${node.type.replace('Node', '')}`, node.name);
                      const desc = isDisabled
                        ? translate('componentProps.workflow.sidebar.node.startNode.limit', 'Only one Start node allowed')
                        : translate(`componentProps.workflow.sidebar.node.${node.type.replace('Node', '')}.description`, node.description);

                      return (
                        <div
                          key={node.type}
                          className={`wf-palette__item${isDisabled ? ' wf-palette__item--disabled' : ''}`}
                          draggable={!isDisabled}
                          onDragStart={isDisabled ? null : event => onDragStart(event, node.type)}
                          role="button"
                          tabIndex={isDisabled ? -1 : 0}
                          aria-disabled={isDisabled || undefined}
                          onClick={isDisabled || !onAdd ? undefined : () => onAdd(node.type)}
                          onKeyDown={isDisabled || !onAdd ? undefined : event => {
                            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onAdd(node.type); }
                          }}
                          title={`${label} — ${desc}`}
                        >
                          <div className="wf-palette__icon">{node.icon}</div>
                          <div className="wf-palette__copy">
                            <div className="wf-palette__name">{label}</div>
                            <div className="wf-palette__desc">{desc}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          <ExtensionPaletteGroup
            nodes={extensionNodes}
            query={query}
            title={translate('componentProps.workflow.sidebar.category.extensions', 'Extensions')}
            onDragStart={onDragStart}
            onAdd={onAdd}
          />
          {totalVisible === 0 && (
            <div style={{ padding: '16px 8px', textAlign: 'center', fontSize: 12, color: 'var(--apb-muted)' }}>
              {translate('help.noResults', 'Nothing found')}
            </div>
          )}
        </div>
      ) : (
        <div className="wf-palette__rail">
          {categoryOrder.map(category => {
            const nodesInCategory = filteredGrouped[category] || [];
            return nodesInCategory.map(node => {
              const isDisabled = node.type === 'startNode' && hasStartNode;
              return (
                <div
                  key={node.type}
                  className={`wf-palette__rail-item${isDisabled ? ' wf-palette__item--disabled' : ''}`}
                  draggable={!isDisabled}
                  onDragStart={isDisabled ? null : event => onDragStart(event, node.type)}
                  role="button"
                  tabIndex={isDisabled ? -1 : 0}
                  aria-label={translate(`componentProps.workflow.sidebar.node.${node.type.replace('Node', '')}`, node.name)}
                  onClick={isDisabled || !onAdd ? undefined : () => onAdd(node.type)}
                  onKeyDown={isDisabled || !onAdd ? undefined : event => {
                    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onAdd(node.type); }
                  }}
                  title={translate(`componentProps.workflow.sidebar.node.${node.type.replace('Node', '')}`, node.name)}
                >
                  {node.icon}
                </div>
              );
            });
          })}
        </div>
      )}
    </aside>
  );
};

export default NodeSidebar;
