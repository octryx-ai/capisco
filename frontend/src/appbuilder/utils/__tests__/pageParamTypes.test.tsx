import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useAppBuilderStore } from '../../store';
import { substituteVarsSql } from '../textResolve';
import { parseParamTypes, withParamType } from '../pageParamTypes';
import { PageParameterTypes } from '../../components/panels/PageParameterTypes';
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: any) => String(o?.defaultValue || k).replace(/{{(\w+)}}/g, (_m, n) => o?.[n] ?? '') })
}));

/** A page parameter declared as text stays a string literal even when it holds digits only. */
afterEach(() => act(() => useAppBuilderStore.getState().setSettings({})));

it('quotes a digit-only value of a text parameter and keeps the old rule for undeclared ones', () => {
  act(() => useAppBuilderStore.getState().setSettings({ paramTypes: '{"customer_id":"text"}' }));
  const params = { customer_id: '14911', n: '25' };
  expect(substituteVarsSql('WHERE customer_id = ${param.customer_id} LIMIT ${param.n}', null, params)).toBe(
    "WHERE customer_id = '14911' LIMIT 25"
  );
});

it('reads and changes the declaration', () => {
  expect(parseParamTypes('{"a":"TEXT","b":"number","c":"date"}')).toEqual({ a: 'text', b: 'number' });
  expect(parseParamTypes('not json')).toEqual({});
  expect(JSON.parse(withParamType('{"a":"text"}', 'b', 'number'))).toEqual({ a: 'text', b: 'number' });
  expect(JSON.parse(withParamType('{"a":"text"}', 'a', 'auto'))).toEqual({});
});

it('lets the builder declare the type of a URL parameter', () => {
  render(<PageParameterTypes values={[['customer_id', '14911']]} />);
  fireEvent.change(screen.getByLabelText('Type of customer_id'), { target: { value: 'text' } });
  expect(parseParamTypes(useAppBuilderStore.getState().settings.paramTypes)).toEqual({ customer_id: 'text' });
});
