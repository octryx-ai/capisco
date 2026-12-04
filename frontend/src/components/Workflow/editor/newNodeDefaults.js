/** Fills in the type-specific starting data of a node dropped onto the canvas. */
export const applyNewNodeDefaults = (newNode, type, { entryPoint, setActiveTab }) => {
  switch (type) {
    case 'startNode':
      newNode.data.entryPoint = entryPoint || 'startEvent';
      newNode.data.isPublic = true; // Default to public
      newNode.data.allowedRoles = []; // Empty array means all roles are allowed
      break;
    case 'conditionalNode':
      newNode.data.condition = 'true';
      break;
    case 'actionNode':
      newNode.data.action = 'doAction';
      newNode.data.inputs = [];
      break;
    case 'errorHandlerNode':
      newNode.data.configuration = {
        action: 'continue' // 'continue' routes to handled, 'fail' to unhandled
      };
      break;
    case 'compensationNode':
      // Which node cleans up and with what - guaranteed to run at the end
      newNode.data.configuration = {
        nodeType: 'keyValueNode',
        label: '',
        configuration: {}
      };
      break;
    case 'idempotencyNode':
      // The key decides whether an operation was already processed
      newNode.data.configuration = {
        key: '',
        scope: '',
        note: ''
      };
      break;
    case 'lockNode':
      // Locks a key for the duration of the workflow; the wait matches the lock timeout of 60000 ms.
      newNode.data.configuration = {
        dataSourceId: null,
        table: '',
        key: {},
        ttlSeconds: 60,
        timeoutMs: 60000,
        retryMs: 100,
        autoRelease: true
      };
      break;
    case 'mappingNode':
      // Field mapping: per row a target field, a source and a fallback
      newNode.data.configuration = {
        targetVariable: 'mapped',
        mappings: []
      };
      break;
    case 'upsertNode':
      // The key columns decide whether to update or to insert
      newNode.data.configuration = {
        dataSourceId: null,
        table: '',
        keyColumns: [],
        values: {}
      };
      break;
    case 'connectorNode':
      newNode.data.configuration = { operation: '', targetRef: '', params: {}, limit: 1000 };
      break;
    case 'tenantPropertyNode':
      newNode.data.configuration = { targetType: 'tenant', target: '', property: '', operation: 'set', value: '', allowedProperties: [] };
      break;
    case 'listEntryNode':
      newNode.data.configuration = {
        operation: 'create',
        list: '',
        tenant: '',
        tenantKey: 'DATA_ID',
        key: '',
        keyType: '',
        level: '',
        tags: '',
        fromDate: '',
        toDate: '',
        allowedLists: []
      };
      break;
    case 'batchNode':
      // The source delivers per page; ${offset}/${pageSize} are available there
      newNode.data.configuration = {
        source: { nodeType: 'dataQueryNode', configuration: {} },
        pageSize: 100,
        maxPages: 1000,
        startOffset: 0,
        itemsPath: 'data',
        itemVariable: 'item'
      };
      break;
    case 'queueNode':
      newNode.data.configuration = {
        brokerType: 'kafka',
        destination: '',
        messageKey: '',
        payload: null // null sends the current workflow variables
      };
      break;
    case 'scriptNode':
      // Only allow registered scripts - remove inline script option
      newNode.data.linkedScriptId = null;
      newNode.data.linkedScriptName = null;
      break;
    case 'loopNode':
      newNode.data.loopType = 'forEach';
      newNode.data.collection = 'items';
      newNode.data.maxIterations = 100;
      newNode.data.itemVariable = 'item';
      newNode.data.indexVariable = 'index';
      newNode.data.collectionData = JSON.stringify(
        [
          { id: 1, name: 'Item 1' },
          { id: 2, name: 'Item 2' },
          { id: 3, name: 'Item 3' }
        ],
        null,
        2
      );
      break;
    case 'dataTransformNode':
      newNode.data.configuration = {
        inputVar: 'data',
        outputVar: '',
        transformations: []
      };
      newNode.data.onOpenEditor = nid => setActiveTab(`transform:${nid}`);
      break;
    case 'dataQueryNode':
      newNode.data.configuration = {
        dataSourceId: null,
        dataSourceName: '',
        query: '',
        maxRows: 100
      };
      break;
    case 'expressionNode':
      newNode.data.configuration = {
        expression: '',
        resultVar: ''
      };
      break;
    case 'keyValueNode':
      newNode.data.configuration = {
        dataSourceId: null,
        dataSourceName: '',
        kvType: '',
        key: '',
        field: ''
      };
      break;
    case 'aggregatorNode':
      newNode.data.configuration = { groupBy: [], aggregations: [] };
      newNode.data.onOpenEditor = nid => setActiveTab(`aggregator:${nid}`);
      break;
    case 'functionNode':
      newNode.data.configuration = { operation: '', inputVar: '', pattern: '', replacement: '', resultVar: '' };
      newNode.data.onOpenEditor = nid => setActiveTab(`function:${nid}`);
      break;
    case 'joinNode':
      newNode.data.configuration = { joinType: 'INNER', leftKey: '', rightKey: '', leftAlias: 'Left', rightAlias: 'Right' };
      newNode.data.onOpenEditor = nid => setActiveTab(`join:${nid}`);
      break;
    case 'validationNode':
      newNode.data.configuration = { validationRules: [], errorHandling: 'mark', outputValid: true, outputInvalid: true };
      newNode.data.onOpenEditor = nid => setActiveTab(`validation:${nid}`);
      break;
    case 'decisionTableNode':
      newNode.data.configuration = {
        tableName: 'Decision Table',
        inputs: [],
        outputs: [],
        rules: []
      };
      newNode.data.onOpenEditor = nid => setActiveTab(`decision:${nid}`);
      break;
  }
  return newNode;
};
