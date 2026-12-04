import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { SpecFields } from '../fields/SpecFields';
import { specSummary } from '../fields/specSummary';
import { FieldItem, writtenKeys } from '../fields/fieldSpec';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o: any = {}) => String(o.defaultValue ?? key) }) }));

const spec: FieldItem[] = [
  {
    kind: 'row',
    items: [
      { key: 'valueField', label: 'Value field' },
      { key: 'decimals', label: 'Decimals', kind: 'number', numberAs: 'number' }
    ]
  },
  { key: 'max', label: 'Bound', fallback: '100' },
  {
    key: 'format',
    label: 'Format',
    kind: 'select',
    fallback: 'decimal',
    options: [
      { value: 'decimal', label: 'Decimal' },
      { value: 'compact', label: 'Compact' }
    ]
  },
  { key: 'showLegend', label: 'Legend', kind: 'toggle', defaultOn: true },
  { key: 'stacked', label: 'Stacked', kind: 'toggle' },
  { key: 'hideWhenEmpty', label: 'Hide when empty', kind: 'toggle', boolean: true },
  { kind: 'group', title: 'Series', when: props => !!props.seriesField, items: [{ key: 'seriesLimit', label: 'Series limit' }] }
];

const setup = (props: Record<string, any>) => {
  const set = vi.fn();
  const view = render(<SpecFields items={spec} props={props} set={set} />);
  return { set, view };
};

describe('SpecFields writes each property in the stored format', () => {
  it('text as typed, numberAs number as a number', () => {
    const { set } = setup({});
    fireEvent.change(screen.getByLabelText('Value field'), { target: { value: 'amount' } });
    expect(set).toHaveBeenLastCalledWith('valueField', 'amount');
    fireEvent.change(screen.getByLabelText('Decimals'), { target: { value: '2' } });
    expect(set).toHaveBeenLastCalledWith('decimals', 2);
  });

  it('clearing a number field writes empty text, not 0', () => {
    const { set } = setup({ decimals: 2 });
    fireEvent.change(screen.getByLabelText('Decimals'), { target: { value: '' } });
    expect(set).toHaveBeenLastCalledWith('decimals', '');
  });

  it('fallbacks show like the legacy `value={p.x || default}` without writing anything', () => {
    const { set } = setup({});
    expect(screen.getByLabelText('Bound')).toHaveValue('100');
    expect(screen.getByLabelText('Format')).toHaveValue('decimal');
    expect(set).not.toHaveBeenCalled();
  });

  it("toggles write 'true'/'false' strings, defaultOn reads unset as on, boolean toggles write booleans", () => {
    const { set } = setup({});
    expect(screen.getByRole('checkbox', { name: 'Legend' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Stacked' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Legend' }));
    expect(set).toHaveBeenLastCalledWith('showLegend', 'false');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Stacked' }));
    expect(set).toHaveBeenLastCalledWith('stacked', 'true');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hide when empty' }));
    expect(set).toHaveBeenLastCalledWith('hideWhenEmpty', true);
  });

  it('a stored value outside the options stays selectable instead of being replaced', () => {
    setup({ format: 'percent' });
    expect(screen.getByLabelText('Format')).toHaveValue('percent');
  });

  it('conditional groups appear only when their condition holds', () => {
    setup({});
    expect(screen.queryByLabelText('Series limit')).not.toBeInTheDocument();
    setup({ seriesField: 'product' });
    expect(screen.getByLabelText('Series limit')).toBeInTheDocument();
  });
});

describe('specSummary', () => {
  it('lists the set values in order, choices by label, toggles that are on by name', () => {
    expect(specSummary(spec, { valueField: 'amount', format: 'compact', stacked: 'true' }, { max: 5 })).toBe('amount · Compact · Legend · Stacked');
  });
  it('with keys: the named parts in that order, unset choices by their fallback label', () => {
    expect(specSummary(spec, { valueField: 'amount' }, { keys: ['format', 'valueField'] })).toBe('Decimal · amount');
  });
  it('never mentions fields that are hidden by their condition', () => {
    expect(specSummary(spec, { seriesLimit: '8' }, { max: 5 })).toBe('Legend');
  });
});

it('writtenKeys names every property a spec can write (rows and groups included)', () => {
  expect(writtenKeys(spec)).toEqual(['valueField', 'decimals', 'max', 'format', 'showLegend', 'stacked', 'hideWhenEmpty', 'seriesLimit']);
});
