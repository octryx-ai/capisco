import { describe, it, expect } from 'vitest';
import { fieldToSave } from '../DialogLibraryPage';

/**
 * The same question as with the list editor: what the form does not know, it
 * must not delete. The fields here are invented - what is tested is the
 * platform, not the contents of any one installation.
 */
describe('field to save', () => {
  it('keeps a setting the form does not know at all', () => {
    const loaded = {
      name: 'listName', label: 'List', type: 'select', column: 1,
      options: ['a', 'b'], value: '', default: '', copyable: false, mandatory: false,
      // A binding to a mapping list - the form shows it nowhere
      mappingList: 'RlmCheckLists'
    };

    expect(fieldToSave(loaded).mappingList).toBe('RlmCheckLists');
  });

  it('still leaves empty settings out', () => {
    const field = fieldToSave({
      name: 'email', label: 'Email', type: 'text', column: 2,
      options: [], value: '', default: '', copyable: false, mandatory: false
    });

    expect(field).toEqual({ name: 'email', label: 'Email', type: 'text', column: 2 });
  });

  it('takes over the settings the form provides', () => {
    const field = fieldToSave({
      name: 'order', label: 'Order', type: 'display', column: 1,
      value: '${output.item.id}', default: 'X', copyable: true, mandatory: true
    });

    expect(field).toEqual({
      name: 'order', label: 'Order', type: 'display', column: 1,
      value: '${output.item.id}', default: 'X', copyable: true, mandatory: true
    });
  });
});
