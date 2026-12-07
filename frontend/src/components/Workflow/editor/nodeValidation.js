/**
 * The event node's rule, shared by the message and the valid flag below.
 * Node types without a rule count as configured, which is a known gap.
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

/** The problem shown in the inspector banner, or null when the node is configured. */
export const getValidationMessageFor = (node, translate) => {
  if (!node) return null;
  const cfg = node.data?.configuration || {};
  switch (node.type) {
    case 'extensionNode': {
      if (!node.data?.extensionType) return translate('componentProps.workflow.validation.extension.type', 'The node type is missing.');
      const missing = (node.data.requiredSettings || []).filter(name => !String(cfg[name] ?? '').trim());
      return missing.length ? translate('componentProps.workflow.validation.extension.required', 'Required: {{fields}}', { fields: missing.join(', ') }) : null;
    }
    case 'expressionNode':
      if (!cfg.expression) return translate('componentProps.workflow.validation.expression.missing', 'Expression is required.');
      return null;
    case 'decisionTableNode':
      if (!cfg.rules || cfg.rules.length === 0) return 'At least one rule is required.';
      return null;
    case 'dataQueryNode':
      if (!cfg.query) return translate('componentProps.workflow.validation.dataquery.query', 'SQL query is required.');
      return null;
    case 'keyValueNode':
      if (!cfg.key) return translate('componentProps.workflow.validation.keyValue.key', 'Key is required.');
      if ((cfg.operation || 'GET') === 'SET' && !cfg.value) return translate('componentProps.workflow.validation.keyValue.value', 'Value is required for SET.');
      if ((cfg.operation || 'GET') === 'EXPIRE' && !(cfg.ttlSeconds > 0))
        return translate('componentProps.workflow.validation.keyValue.ttl', 'TTL seconds must be > 0 for EXPIRE.');
      return null;
    case 'dataTransformNode':
      if (!Array.isArray(cfg.transformations) || cfg.transformations.length === 0) return 'At least one transformation is required.';
      return null;
    case 'aggregatorNode':
      if (!Array.isArray(cfg.aggregations) || cfg.aggregations.length === 0) return 'At least one aggregation is required.';
      return null;
    case 'functionNode':
      if (!cfg.operation || !cfg.inputVar) return 'Operation and inputVar are required.';
      return null;
    case 'joinNode':
      if (!cfg.leftKey || !cfg.rightKey) return 'leftKey and rightKey are required.';
      return null;
    case 'validationNode':
      if (!Array.isArray(cfg.validationRules) || cfg.validationRules.length === 0) return 'At least one validation rule is required.';
      return null;
    case 'eventNode':
      return eventNodeProblem(cfg, translate);
    default:
      return null;
  }
};

/** Whether the node's configuration passes the basic checks. */
export const validateNodeBasic = (node, translate) => {
  const cfg = node.data?.configuration || {};
  switch (node.type) {
    case 'expressionNode':
      return !!cfg.expression;
    case 'decisionTableNode':
      return Array.isArray(cfg.rules) && cfg.rules.length > 0;
    case 'dataQueryNode':
      return !!cfg.query;
    case 'keyValueNode':
      if (!cfg.key) return false;
      if ((cfg.operation || 'GET') === 'SET' && !cfg.value) return false;
      if ((cfg.operation || 'GET') === 'EXPIRE' && !(cfg.ttlSeconds > 0)) return false;
      return true;
    case 'dataTransformNode':
      return Array.isArray(cfg.transformations) && cfg.transformations.length > 0;
    case 'aggregatorNode':
      return Array.isArray(cfg.aggregations) && cfg.aggregations.length > 0;
    case 'functionNode':
      return !!cfg.operation && !!cfg.inputVar;
    case 'joinNode':
      return !!cfg.leftKey && !!cfg.rightKey;
    case 'validationNode':
      return Array.isArray(cfg.validationRules) && cfg.validationRules.length > 0;
    case 'eventNode':
      return eventNodeProblem(cfg, translate) === null;
    default:
      return true;
  }
};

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
