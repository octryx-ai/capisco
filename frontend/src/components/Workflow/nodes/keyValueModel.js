/** Operations per kind of data source and mode. */
export const OPERATIONS = {
  DYNAMODB: {
    read: ['GET_ITEM', 'SCAN', 'LIST_TABLES'],
    write: ['PUT_ITEM', 'UPDATE_ITEM', 'DELETE_ITEM']
  },
  REDIS: {
    read: ['GET', 'HGETALL', 'SCAN'],
    write: ['SET', 'DEL']
  }
};

/** Operations that need a table. */
export const NEEDS_TABLE = ['GET_ITEM', 'PUT_ITEM', 'UPDATE_ITEM', 'DELETE_ITEM', 'SCAN'];

/** Operations that only exist on DynamoDB; used to guess the kind without a loaded source. */
const DYNAMO_ONLY = ['GET_ITEM', 'PUT_ITEM', 'UPDATE_ITEM', 'DELETE_ITEM', 'LIST_TABLES'];

/** A config value as display text; objects (a DynamoDB key) become JSON so React can render them. */
export const asText = value => {
  if (value === null || value === undefined || value === '') return '';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
};

/**
 * An operation that matches the kind and the mode. After a switch of source or mode the old one may no longer fit, so it is replaced here instead of
 * failing at runtime.
 */
export const matchingOperation = (isDynamo, mode, current) => {
  const allowed = OPERATIONS[isDynamo ? 'DYNAMODB' : 'REDIS'][mode] || [];
  return allowed.includes(current) ? current : allowed[0];
};

/**
 * Converts the key on a kind switch: DynamoDB expects an object, Redis a string. Where the conversion is ambiguous the key is cleared rather than kept broken.
 */
export const transformKey = (value, toDynamo) => {
  if (value === null || value === undefined || value === '') return undefined;
  if (toDynamo) {
    return typeof value === 'object' ? value : undefined;
  }
  if (typeof value !== 'object') return value;
  const values = Object.values(value);
  return values.length === 1 ? String(values[0]) : undefined;
};

/** Key-value sources: direct Redis and DynamoDB connections plus external key-value sources. */
export const isKeyValueSource = ds =>
  ds.sourceType === 'REDIS' || ds.sourceType === 'DYNAMODB' || (ds.sourceType === 'EXTERNAL_DATABASE' && ds.externalApiCategory === 'KEY_VALUE');

/** The source kind from the loaded data source, otherwise guessed from the operation. */
export const sourceKindFor = (selectedDs, operationName) => selectedDs?.sourceType || (DYNAMO_ONLY.includes(operationName) ? 'DYNAMODB' : 'REDIS');

/** Operations to offer; the configured one always stays listed so it does not vanish on first click. */
export const availableOperationsFor = (isDynamo, mode, operationName) => {
  const allowed = OPERATIONS[isDynamo ? 'DYNAMODB' : 'REDIS'][mode] || [];
  return operationName && !allowed.includes(operationName) ? [operationName, ...allowed] : allowed;
};

/**
 * The config patch and the hint text for a switch to another data source. Operation, key and table are adjusted to the new kind, and every adjustment
 * is named in the hint.
 */
export const datasourceChange = ({ newId, ds, mode, operation, isDynamo, config, translate }) => {
  const newIsDynamo = ds?.sourceType === 'DYNAMODB';
  const newOperation = matchingOperation(newIsDynamo, mode, operation);
  const patch = {
    dataSourceId: newId,
    dataSourceName: ds?.name || '',
    kvType: ds?.externalDatabaseName || ''
  };
  const notes = [];
  if (ds && newOperation !== operation) {
    patch.operation = newOperation;
    notes.push(`${operation} → ${newOperation}`);
  }
  if (ds && newIsDynamo !== isDynamo) {
    const transformed = transformKey(config.key, newIsDynamo);
    if (transformed !== config.key) {
      patch.key = transformed;
      notes.push(translate('componentProps.workflow.node.keyValue.keyAdjusted', 'key adjusted'));
    }
    if (!newIsDynamo && config.table) {
      patch.table = undefined;
      notes.push(translate('componentProps.workflow.node.keyValue.tableDropped', 'table removed'));
    }
  }
  return { patch, hint: notes.length ? notes.join(', ') : null };
};
