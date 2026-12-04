import React from 'react';
import KeyValueJsonField from './KeyValueJsonField';
import { NEEDS_TABLE, asText } from './keyValueModel';

/** The inputs that depend on the chosen operation: table, lock options, key, item, pattern and value. */
const KeyValueOperationFields = ({ operation, isDynamo, config, table, keyName, fieldPattern, limit, value, ttlSeconds, updateConfig, translate }) => {
  const jsonErrorText = translate('componentProps.workflow.node.keyValue.json.invalid', 'Not valid JSON - not saved');
  return (
    <>
      {NEEDS_TABLE.includes(operation) && isDynamo && (
        <div>
          <div className="font-medium mb-1">{translate('componentProps.workflow.node.keyValue.table', 'Table')}</div>
          <input
            className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950 font-mono"
            value={table}
            onChange={e => updateConfig({ table: e.target.value })}
          />
        </div>
      )}

      {/* Lock on read, release on write, each in ONE call. Separate steps would leave a window in which another run reads the same record. */}
      {operation === 'GET_ITEM' && isDynamo && (
        <div className="bg-amber-50 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 rounded px-2 py-1 space-y-1">
          <label className="flex items-center">
            <input type="checkbox" className="mr-2" checked={config.lock === true} onChange={e => updateConfig({ lock: e.target.checked || undefined })} />
            {translate('componentProps.workflow.node.keyValue.lockOnRead', 'Lock while reading')}
          </label>
          {config.lock === true && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="mb-1">{translate('componentProps.workflow.node.keyValue.hold', 'Hold (s)')}</div>
                <input
                  type="number"
                  min={1}
                  className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950"
                  value={asText(config.ttlSeconds)}
                  onChange={e => updateConfig({ ttlSeconds: e.target.value ? Number(e.target.value) : undefined })}
                  placeholder="60"
                />
              </div>
              <div>
                <div className="mb-1">{translate('componentProps.workflow.node.keyValue.wait', 'Wait (ms)')}</div>
                <input
                  type="number"
                  min={0}
                  className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950"
                  value={asText(config.timeoutMs)}
                  onChange={e => updateConfig({ timeoutMs: e.target.value ? Number(e.target.value) : undefined })}
                  placeholder="60000"
                />
              </div>
            </div>
          )}
        </div>
      )}
      {operation === 'PUT_ITEM' && isDynamo && (
        <div className="bg-amber-50 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 rounded px-2 py-1">
          <label className="flex items-center">
            <input
              type="checkbox"
              className="mr-2"
              checked={config.unlock !== false}
              onChange={e => updateConfig({ unlock: e.target.checked ? undefined : false })}
            />
            {translate('componentProps.workflow.node.keyValue.unlockOnWrite', 'Release the lock when writing')}
          </label>
          <div className="text-[11px] mt-1">
            {translate(
              'componentProps.workflow.node.keyValue.unlockHint',
              'Writing replaces the whole record, so the lock is dropped with it. Keeping it needs lockedUntil.'
            )}
          </div>
        </div>
      )}

      {['GET_ITEM', 'UPDATE_ITEM', 'DELETE_ITEM'].includes(operation) && (
        <KeyValueJsonField
          caption={translate('componentProps.workflow.node.keyValue.key', 'Key')}
          value={config.key}
          onValueChange={fresh => updateConfig({ key: fresh })}
          placeholderText={'{"partitionKey": "${var}"}'}
          errorText={jsonErrorText}
        />
      )}
      {/*
       * UPDATE_ITEM changes single attributes (also one map entry) without replacing the record.
       * A path is a list of attribute names; ${var} works in names and values.
       */}
      {operation === 'UPDATE_ITEM' && (
        <>
          <KeyValueJsonField
            caption={translate('componentProps.workflow.node.keyValue.update.set', 'Set (path and value)')}
            value={config.set}
            onValueChange={fresh => updateConfig({ set: fresh })}
            placeholderText={'[{"path": ["labels", "${order_id}"], "value": {"status": "shipped"}}]'}
            errorText={jsonErrorText}
          />
          <KeyValueJsonField
            caption={translate('componentProps.workflow.node.keyValue.update.remove', 'Remove (path)')}
            value={config.remove}
            onValueChange={fresh => updateConfig({ remove: fresh })}
            placeholderText={'[{"path": ["labels", "${order_id}"]}]'}
            errorText={jsonErrorText}
          />
          <div className="text-[11px] opacity-80">
            {translate('componentProps.workflow.node.keyValue.update.hint', 'A path is a list of attribute names. A missing map on the path is created empty.')}
          </div>
        </>
      )}
      {operation === 'PUT_ITEM' && (
        <KeyValueJsonField
          caption={translate('componentProps.workflow.node.keyValue.item', 'Item')}
          value={config.item}
          onValueChange={fresh => updateConfig({ item: fresh })}
          placeholderText={'{"partitionKey": "${var}"}'}
          errorText={jsonErrorText}
        />
      )}
      {['GET', 'SET', 'DEL', 'HGETALL'].includes(operation) && (
        <div>
          <div className="font-medium mb-1">{translate('componentProps.workflow.node.keyValue.key', 'Key')}</div>
          <input
            className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950 font-mono"
            value={keyName}
            onChange={e => updateConfig({ key: e.target.value })}
          />
        </div>
      )}

      {operation === 'SCAN' && (
        <div className="grid grid-cols-2 gap-2">
          {!isDynamo && (
            <div>
              <div className="font-medium mb-1">{translate('componentProps.workflow.node.keyValue.pattern', 'Pattern')}</div>
              <input
                className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950 font-mono"
                value={fieldPattern}
                onChange={e => updateConfig({ pattern: e.target.value })}
              />
            </div>
          )}
          <div>
            <div className="font-medium mb-1">{translate('componentProps.workflow.node.keyValue.limit', 'Limit')}</div>
            <input
              type="number"
              min={1}
              className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950"
              value={limit}
              onChange={e => updateConfig({ limit: e.target.value ? Number(e.target.value) : undefined })}
            />
          </div>
        </div>
      )}

      {operation === 'SET' && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="font-medium mb-1">{translate('componentProps.workflow.node.keyValue.value', 'Value')}</div>
            <input
              className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950"
              value={value}
              onChange={e => updateConfig({ value: e.target.value })}
              placeholder={translate('componentProps.workflow.node.keyValue.value.placeholder', 'supports ${vars}')}
            />
          </div>
          <div>
            <div className="font-medium mb-1">{translate('componentProps.workflow.node.keyValue.ttl', 'TTL (seconds)')}</div>
            <input
              type="number"
              min={1}
              className="input input-sm w-full dark:border-node-data-700 dark:bg-node-data-950"
              value={ttlSeconds}
              onChange={e => updateConfig({ ttlSeconds: e.target.value })}
            />
          </div>
        </div>
      )}
    </>
  );
};

export default KeyValueOperationFields;
