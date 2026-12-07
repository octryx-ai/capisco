/**
 * The event node's rule, shared by the message and the valid flag below.
 */
export const eventNodeProblem = (cfg, translate) => {
  if (!(cfg.title || '').trim()) {
    return translate('componentProps.workflow.validation.event.title', 'A title is required.');
  }
  if ((cfg.eventType || 'IN_APP') === 'IN_APP') {
    const link = (cfg.link || '').trim();
    if (!link) {
      return translate('componentProps.workflow.validation.event.link', 'A link is required for in-app notifications.');
    }
    if (!/^\/(?!\/)/.test(link) || link.includes('\\')) {
      return translate('componentProps.workflow.validation.event.linkShape', 'The link has to be a path inside the application: one leading slash, no scheme.');
    }
  }
  return null;
};

const blank = value => !String(value ?? '').trim();
const empty = value => !Array.isArray(value) || value.length === 0;

/**
 * The problem shown in the inspector banner and on the canvas, or null when the node has what it needs to run. One
 * rule per node type; the keys are the ones the engine reads.
 */
export const getValidationMessageFor = (node, translate) => {
  if (!node) return null;
  const cfg = node.data?.configuration || {};
  const v = (key, text, values) => translate(`componentProps.workflow.validation.${key}`, text, values);
  switch (node.type) {
    case 'extensionNode': {
      if (!node.data?.extensionType) return v('extension.type', 'The node type is missing.');
      const missing = (node.data.requiredSettings || []).filter(name => blank(cfg[name]));
      return missing.length ? v('extension.required', 'Required: {{fields}}', { fields: missing.join(', ') }) : null;
    }
    case 'expressionNode':
      return blank(cfg.expression) ? v('expression.missing', 'Expression is required.') : null;
    case 'decisionTableNode':
      return empty(cfg.rules) ? v('decisionTable.rules', 'At least one rule is required.') : null;
    case 'dataQueryNode':
      if (blank(cfg.dataSourceId)) return v('dataquery.source', 'Choose a data source.');
      return blank(cfg.query) ? v('dataquery.query', 'SQL query is required.') : null;
    case 'keyValueNode':
      if (blank(cfg.key)) return v('keyValue.key', 'Key is required.');
      if ((cfg.operation || 'GET') === 'SET' && blank(cfg.value)) return v('keyValue.value', 'Value is required for SET.');
      if ((cfg.operation || 'GET') === 'EXPIRE' && !(cfg.ttlSeconds > 0)) return v('keyValue.ttl', 'TTL seconds must be > 0 for EXPIRE.');
      return null;
    case 'dataTransformNode':
      return empty(cfg.transformations) ? v('transform.rules', 'At least one transformation is required.') : null;
    case 'aggregatorNode':
      return empty(cfg.aggregations) ? v('aggregator.rules', 'Add at least one result (function and column).') : null;
    case 'functionNode':
      return blank(cfg.operation) || blank(cfg.inputVar) ? v('function.required', 'Choose an operation and the value it works on.') : null;
    case 'joinNode':
      if (blank(cfg.leftVar) || blank(cfg.rightVar)) return v('join.rows', 'Name the left and the right rows.');
      return blank(cfg.leftKey) || blank(cfg.rightKey) ? v('join.keys', 'Name the key column on both sides.') : null;
    case 'validationNode':
      return empty(cfg.validationRules) ? v('validation.rules', 'At least one validation rule is required.') : null;
    case 'eventNode':
      return eventNodeProblem(cfg, translate);
    case 'httpRequestNode':
      return blank(cfg.url) ? v('http.url', 'Give the address (or a path with a service connection).') : null;
    case 'subflowNode':
      return blank(cfg.workflowId) && blank(cfg.workflowName) && !cfg.selectedWorkflow
        ? v('subflow.workflow', 'Choose the workflow to run.') : null;
    case 'queueNode':
      return blank(cfg.destination) ? v('queue.destination', 'Give the topic or queue.') : null;
    case 'scriptNode':
      return blank(node.data?.linkedScriptId) && blank(node.data?.scriptContent) ? v('script.missing', 'Choose a script.') : null;
    case 'approvalNode':
      return blank(cfg.title) ? v('approval.title', 'Give the approval a title.') : null;
    case 'upsertNode':
      return blank(cfg.dataSourceId) || blank(cfg.table) || blank(cfg.keyColumns)
        ? v('upsert.required', 'Choose a data source and give the table and its key columns.') : null;
    case 'lockNode':
      if (blank(cfg.dataSourceId)) return v('lock.source', 'Choose a data source.');
      return blank(cfg.key) || cfg.key === '{}' ? v('lock.key', 'Give the key that is held.') : null;
    case 'waitForEventNode':
      return blank(cfg.eventName) ? v('waitForEvent.name', 'Give the name of the event.') : null;
    case 'idempotencyNode':
      return blank(cfg.key) ? v('idempotency.key', 'Give the key that identifies a case.') : null;
    case 'batchNode':
      if (blank(cfg.source?.nodeType)) return v('batch.source', 'Choose what loads a page.');
      return nestedProblem(cfg.source.nodeType, cfg.source.configuration, translate);
    case 'connectorNode':
      return blank(cfg.operation) ? v('connector.operation', 'Choose the connector operation.') : null;
    case 'compensationNode':
      if (blank(cfg.nodeType)) return v('compensation.type', 'Choose what the cleanup runs.');
      return nestedProblem(cfg.nodeType, cfg.configuration, translate);
    case 'mappingNode':
      return empty(cfg.mappings) ? v('mapping.rows', 'Add at least one field.') : null;
    case 'listEntryNode': {
      if (blank(cfg.list)) return v('listEntry.list', 'Choose the list.');
      const operation = cfg.operation || 'create';
      if (operation !== 'create' && blank(cfg.entryId) && (blank(cfg.matchColumn) || blank(cfg.matchValue))) {
        return v('listEntry.which', 'Say which entry: a column and its value, or the entry id.');
      }
      if (operation === 'create' && !Object.values(cfg.values || {}).some(value => !blank(value))) {
        return v('listEntry.values', 'Fill in at least one value.');
      }
      return null;
    }
    case 'authorizationNode':
      return empty(cfg.requiredRoles) && empty(cfg.deniedRoles) ? v('authorization.roles', 'Choose at least one required or denied role.') : null;
    case 'loopNode':
      if ((cfg.loopType || 'FOR_COUNT') === 'FOR_EACH' && blank(cfg.collection) && blank(cfg.arrayVariable)) {
        return v('loop.collection', 'Name the list to go through.');
      }
      if (['WHILE', 'UNTIL'].includes(cfg.loopType) && blank(cfg.condition)) return v('loop.condition', 'Give the condition.');
      return null;
    default:
      return null;
  }
};

/** The problem of a step another node runs (a cleanup, a page loader), checked by that step's own rule. */
const nestedProblem = (type, configuration, translate) =>
  getValidationMessageFor({ id: 'nested', type, data: { configuration: configuration || {} } }, translate);

/** Whether the node's configuration passes the checks of the banner above. */
export const validateNodeBasic = (node, translate) => getValidationMessageFor(node, translate) === null;

/** Marks an invalid node with a red ring and sets data.configured. */
export const applyValidationToNode = (node, translate) => {
  const isValid = validateNodeBasic(node, translate);
  const baseClass = (node.className || '').replace(/\s*ring-2\s*ring-red-500/g, '');
  return {
    ...node,
    className: isValid ? baseClass : `${baseClass} ring-2 ring-red-500`,
    data: { ...node.data, configured: isValid }
  };
};
