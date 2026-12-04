import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { JsonListEditor } from '../list/JsonListEditor';
import { parseJsonList, serializeJsonList } from '../list/jsonList';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options: any = {}) =>
  String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) => String(options[name] ?? '')) }) }));

const columns = [
  { key: 'value', label: 'Value' },
  { key: 'label', label: 'Label' },
  { key: 'max', label: 'Maximum', type: 'number' as const },
  { key: 'disabled', label: 'Disabled', type: 'checkbox' as const },
  { key: 'tone', label: 'Tone', type: 'select' as const, options: ['neutral', 'red'] }
];

it('round-trips exactly: an untouched list is never rewritten, the stored style is kept, unknown keys survive', () => {
  const compact = '[{"value":"a","label":"A","extra":{"x":1}},{"value":"b","label":"B"}]';
  expect(serializeJsonList(parseJsonList(compact).rows, compact)).toBe(compact);
  const pretty = JSON.stringify(JSON.parse(compact), null, 2);
  expect(serializeJsonList(parseJsonList(pretty).rows, pretty)).toBe(pretty);

  const onChange = vi.fn();
  render(<JsonListEditor label="Options" value={compact} onChange={onChange} columns={columns} />);
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.change(screen.getAllByLabelText('Label')[0], { target: { value: 'Alpha' } });
  expect(onChange).toHaveBeenLastCalledWith('[{"value":"a","label":"Alpha","extra":{"x":1}},{"value":"b","label":"B"}]');
});

it('adds, removes and reorders rows; numbers, checkboxes and selects are written with their types', () => {
  const onChange = vi.fn();
  const value = JSON.stringify([{ value: 'a' }, { value: 'b' }], null, 2);
  render(<JsonListEditor label="Options" value={value} onChange={onChange} columns={columns} newRow={() => ({ value: '', label: '' })} />);
  fireEvent.click(screen.getAllByRole('button', { name: 'Move down' })[0]);
  expect(onChange).toHaveBeenLastCalledWith(JSON.stringify([{ value: 'b' }, { value: 'a' }], null, 2));
  fireEvent.change(screen.getAllByLabelText('Maximum')[0], { target: { value: '5' } });
  expect(JSON.parse(onChange.mock.lastCall![0])[0]).toEqual({ value: 'a', max: 5 });
  fireEvent.click(screen.getAllByLabelText('Disabled')[1]);
  expect(JSON.parse(onChange.mock.lastCall![0])[1]).toEqual({ value: 'b', disabled: true });
  fireEvent.change(screen.getAllByLabelText('Tone')[0], { target: { value: 'red' } });
  expect(JSON.parse(onChange.mock.lastCall![0])[0]).toEqual({ value: 'a', tone: 'red' });
  fireEvent.click(screen.getByRole('button', { name: /Add entry/ }));
  expect(JSON.parse(onChange.mock.lastCall![0])).toEqual([{ value: 'a' }, { value: 'b' }, { value: '', label: '' }]);
  fireEvent.click(screen.getAllByRole('button', { name: 'Remove entry' })[0]);
  expect(JSON.parse(onChange.mock.lastCall![0])).toEqual([{ value: 'b' }]);
});

it('keeps invalid text for the raw editor only, and the raw editor writes exactly what is typed', () => {
  const onChange = vi.fn();
  render(<JsonListEditor label="Options" value="[{oops" onChange={onChange} columns={columns} />);
  expect(screen.getByRole('alert')).toBeVisible();
  expect(screen.getByRole('button', { name: /Add entry/ })).toBeDisabled();
  const raw = screen.getByRole('textbox', { name: 'Configuration JSON' });
  expect(raw).toHaveValue('[{oops');
  fireEvent.change(raw, { target: { value: '[ {"value": "x"} ]' } });
  expect(onChange).toHaveBeenLastCalledWith('[ {"value": "x"} ]');
});

describe('JsonListEditor row titles', () => {
  it('resolves a "t:" label like the viewer instead of showing the raw key', () => {
    // The mocked t answers with the key itself, which is what resolveI18n shows for a key without text.
    render(<JsonListEditor label="Tabs" value='[{"label":"t:tabs.overview"}]' onChange={() => {}} columns={[{ key: 'label', label: 'Label' }]} />);
    expect(screen.queryByText('t:tabs.overview')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'tabs.overview' })).toHaveAttribute('aria-expanded');
  });
});
