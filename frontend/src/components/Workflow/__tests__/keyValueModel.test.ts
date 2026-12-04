import {describe, expect, it} from 'vitest';
import {
  asText, availableOperationsFor, datasourceChange, isKeyValueSource, matchingOperation, sourceKindFor, transformKey
} from '../nodes/keyValueModel';

const translate = (_key: string, fallback: string) => fallback;

describe('keyValueModel', () => {
  it('renders objects as JSON text and empty values as empty', () => {
    expect(asText({record_key: 'a'})).toBe('{"record_key":"a"}');
    expect(asText(null)).toBe('');
    expect(asText(5)).toBe('5');
  });

  it('keeps a fitting operation and replaces one that no longer fits', () => {
    expect(matchingOperation(true, 'write', 'UPDATE_ITEM')).toBe('UPDATE_ITEM');
    expect(matchingOperation(false, 'write', 'PUT_ITEM')).toBe('SET');
  });

  it('converts the key only where the conversion is unambiguous', () => {
    expect(transformKey('abc', true)).toBeUndefined();
    expect(transformKey({id: 'abc'}, false)).toBe('abc');
    expect(transformKey({a: 1, b: 2}, false)).toBeUndefined();
  });

  it('keeps the configured operation listed even when it does not fit the kind', () => {
    expect(availableOperationsFor(false, 'read', 'GET_ITEM')).toEqual(['GET_ITEM', 'GET', 'HGETALL', 'SCAN']);
    expect(sourceKindFor(undefined, 'LIST_TABLES')).toBe('DYNAMODB');
    expect(isKeyValueSource({sourceType: 'EXTERNAL_DATABASE', externalApiCategory: 'KEY_VALUE'})).toBe(true);
  });

  it('adjusts operation, key and table when switching from DynamoDB to Redis', () => {
    const change = datasourceChange({
      newId: 7, ds: {id: 7, name: 'cache', sourceType: 'REDIS'}, mode: 'read', operation: 'GET_ITEM',
      isDynamo: true, config: {key: {id: 'k1'}, table: 'items'}, translate
    });
    expect(change.patch).toEqual({
      dataSourceId: 7, dataSourceName: 'cache', kvType: '', operation: 'GET', key: 'k1', table: undefined
    });
    expect(change.hint).toBe('GET_ITEM → GET, key adjusted, table removed');
  });
});
