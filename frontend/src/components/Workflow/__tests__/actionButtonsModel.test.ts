import {describe, expect, it} from 'vitest';
import {buildButtonPayload, emptyForm, parseTemplate, toEditForm} from '../actionButtonsModel';

describe('actionButtonsModel', () => {
  it('accepts only a JSON object as input template', () => {
    expect(parseTemplate({inputTemplate: '{"orderId": ""}'})).toEqual({orderId: ''});
    expect(parseTemplate({inputTemplate: '[1, 2]'})).toEqual({});
    expect(parseTemplate({inputTemplate: '{broken'})).toEqual({});
    expect(parseTemplate({})).toEqual({});
  });

  it('round-trips roles between the stored JSON list and the comma separated form field', () => {
    const form = toEditForm({id: 3, workflowId: 12, allowedRoles: '["ADMIN","USER"]', inputTemplate: null});
    expect(form).toMatchObject({workflowId: '12', allowedRoles: 'ADMIN, USER', inputTemplate: ''});
    expect(buildButtonPayload(form)).toMatchObject({workflowId: 12, allowedRoles: '["ADMIN","USER"]', inputTemplate: null});
  });

  it('sends null for empty roles and template', () => {
    const payload = buildButtonPayload({...emptyForm, workflowId: '4', inputTemplate: '  ', allowedRoles: ' '});
    expect(payload).toMatchObject({workflowId: 4, inputTemplate: null, allowedRoles: null});
  });
});
