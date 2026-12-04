import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { KeyValueEditor } from '../keyvalue/KeyValueEditor';
import { parseKeyValue, serializeKeyValue } from '../keyvalue/keyValue';
import { PageLinkEditor } from '../keyvalue/PageLinkEditor';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options: any = {}) =>
  String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) => String(options[name] ?? '')) }) }));

it('round-trips exactly: entry order (also numeric keys), value types and the stored style', () => {
  // JSON.parse alone would move "2" and "10" before "b"; the text order must survive.
  const compact = '{"b":"x","10":{"text":"Ten","extra":[1,2]},"2":3,"*":true}';
  expect(serializeKeyValue(parseKeyValue(compact).entries, compact)).toBe(compact);
  const pretty = '{\n  "b": "x",\n  "10": {\n    "text": "Ten",\n    "extra": [\n      1,\n      2\n    ]\n  },\n  "2": 3\n}';
  expect(serializeKeyValue(parseKeyValue(pretty).entries, pretty)).toBe(pretty);
  expect(parseKeyValue('{"a":1').invalid).toBe(true);
  expect(parseKeyValue('[1]').invalid).toBe(true);
  expect(parseKeyValue('').entries).toEqual([]);
});

it('edits a simple map without touching the other entries; an untouched value is never rewritten', () => {
  const stored = '{"ok":"good","10":"critical"}';
  const onChange = vi.fn();
  render(<KeyValueEditor label="Colours" value={stored} onChange={onChange} keyLabel="State" valueLabel="Colour" />);
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Colour for 10'), { target: { value: 'warning' } });
  expect(onChange).toHaveBeenLastCalledWith('{"ok":"good","10":"warning"}');
  fireEvent.change(screen.getByLabelText('State, entry 1'), { target: { value: 'fine' } });
  expect(onChange).toHaveBeenLastCalledWith('{"fine":"good","10":"critical"}');
  fireEvent.click(screen.getByRole('button', { name: 'Remove ok' }));
  expect(onChange).toHaveBeenLastCalledWith('{"10":"critical"}');
});

it('keeps an entry without key or with a duplicate key as a draft - the saved value is not touched', () => {
  const onChange = vi.fn();
  render(<KeyValueEditor label="Colours" value='{"ok":"good"}' onChange={onChange} keyLabel="State" valueLabel="Colour" />);
  fireEvent.click(screen.getByRole('button', { name: 'Add entry' }));
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByText(/Enter a key/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('State, entry 2'), { target: { value: 'ok' } });
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent(/used twice/);
  fireEvent.change(screen.getByLabelText('State, entry 2'), { target: { value: 'late' } });
  expect(onChange).toHaveBeenLastCalledWith('{"ok":"good","late":""}');
});

it('object map: a short text entry stays text until it needs to be an object; unknown settings survive', () => {
  const stored = '{"01":"Urgent","02":{"text":"OK","color":"#2e7d32","tooltip":"keep"}}';
  const onChange = vi.fn();
  const shortKey = (text: string) => text.startsWith('#') ? 'color' : 'text';
  render(<KeyValueEditor label="Mapping" value={stored} onChange={onChange} keyLabel="Value" shortKey={shortKey}
    valueColumns={[{ key: 'text', label: 'Text', omitEmpty: true }, { key: 'color', label: 'Colour', omitEmpty: true }]} />);
  fireEvent.click(screen.getByRole('button', { name: '01' }));
  fireEvent.change(screen.getAllByLabelText('Text')[0], { target: { value: 'Urgent!' } });
  expect(onChange).toHaveBeenLastCalledWith('{"01":"Urgent!","02":{"text":"OK","color":"#2e7d32","tooltip":"keep"}}');
  fireEvent.change(screen.getAllByLabelText('Colour')[0], { target: { value: '#c02f2f' } });
  expect(onChange).toHaveBeenLastCalledWith('{"01":{"text":"Urgent","color":"#c02f2f"},"02":{"text":"OK","color":"#2e7d32","tooltip":"keep"}}');
});

it('never overwrites text that is not an object: alert plus the raw editor', () => {
  const onChange = vi.fn();
  render(<KeyValueEditor label="Colours" value='{"ok":' onChange={onChange} keyLabel="State" valueLabel="Colour" />);
  expect(screen.getByRole('alert')).toHaveTextContent(/Not a valid JSON object/);
  expect(screen.getByRole('button', { name: 'Add entry' })).toBeDisabled();
  expect(screen.getByLabelText('Configuration JSON')).toHaveValue('{"ok":');
});

it('page link: parameters edited as entries, other keys of the link kept, emptied link removed', () => {
  const stored = '{"pageId":12,"params":{"id":"record_id"},"title":"keep"}';
  const onChange = vi.fn();
  render(<PageLinkEditor label="Row opens page" value={stored} onChange={onChange} />);
  fireEvent.change(screen.getByLabelText('Field for id'), { target: { value: 'ticket_id' } });
  expect(onChange).toHaveBeenLastCalledWith('{"pageId":12,"params":{"id":"ticket_id"},"title":"keep"}');
  fireEvent.change(screen.getByLabelText('Page ID'), { target: { value: '15' } });
  expect(onChange).toHaveBeenLastCalledWith('{"pageId":15,"params":{"id":"record_id"},"title":"keep"}');

  onChange.mockClear();
  const { unmount } = render(<PageLinkEditor label="Other" value='{"pageId":3}' onChange={onChange} />);
  fireEvent.change(screen.getAllByLabelText('Page ID')[1], { target: { value: '' } });
  expect(onChange).toHaveBeenLastCalledWith('');
  unmount();
});
