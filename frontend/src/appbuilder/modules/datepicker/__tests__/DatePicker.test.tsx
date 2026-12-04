import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DatePickerComponent } from '../DatePickerComponent';
import { DatePickerProperties } from '../DatePickerProperties';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (_: string, options: any) => options?.defaultValue || _ }) }));
vi.mock('../../../utils/textResolve', () => ({ resolveI18n: (value: string) => value || '', resolveAll: (value: string) => value }));
const widget = (properties: any = {}) => ({ id: 'date-widget', type: 'datepicker', properties }) as any;
let previousInputs: any;
let previousActionInputs: any;
beforeEach(() => {
  previousInputs = (window as any).appBuilderInputs;
  previousActionInputs = (window as any).appBuilderActionInputs;
  (window as any).appBuilderInputs = { other: 'preserved' };
  (window as any).appBuilderActionInputs = { other: 'preserved' };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  (window as any).appBuilderInputs = previousInputs;
  (window as any).appBuilderActionInputs = previousActionInputs;
});
it.each([
  ['date', 'date', '2026-10-14', '2026-10-15'],
  ['datetime', 'datetime-local', '2026-10-14T06:00', '2026-10-15T06:00:13.025'],
  ['time', 'time', '06:00', '07:00:13.025'],
  ['month', 'month', '2026-10', '2026-11']
])('existing widget %s mode preserves exact initial/action values, state aliases and native constraints', (mode, type, initial, changed) => {
  const event = vi.fn();
  document.addEventListener('appbuilder-input-changed', event);
  try {
    render(
      <DatePickerComponent
        component={widget({ mode, label: 'Selection', defaultValue: initial, stateName: 'selected-date', min: initial, max: changed })}
        editMode={false}
      />
    );
    const input = screen.getByLabelText('Selection');
    expect(input).toHaveAccessibleName('Selection');
    expect(input).toHaveAttribute('type', type);
    expect(input).toHaveAttribute('min', initial);
    expect(input).toHaveAttribute('max', changed);
    expect(input).not.toHaveAttribute('step');
    expect(input).toHaveClass('input');
    expect((window as any).appBuilderInputs).toEqual({ other: 'preserved', 'date-widget': initial, 'selected-date': initial });
    expect((window as any).appBuilderActionInputs).toEqual({ other: 'preserved', 'date-widget': initial, 'selected-date': initial });
    expect(event).toHaveBeenCalledTimes(1);
    expect(event.mock.calls[0][0].detail).toEqual({ componentId: 'date-widget', name: 'selected-date', value: initial });
    fireEvent.change(input, { target: { value: changed } });
    expect(event).toHaveBeenCalledTimes(2);
    expect(event.mock.calls[1][0].detail).toEqual({ componentId: 'date-widget', name: 'selected-date', value: changed });
    expect((window as any).appBuilderInputs['selected-date']).toBe(changed);
    expect((window as any).appBuilderActionInputs['selected-date']).toBe(changed);
    fireEvent.blur(input);
    expect(event).toHaveBeenCalledTimes(2);
  } finally {
    document.removeEventListener('appbuilder-input-changed', event);
  }
});
it.each(['date', 'datetime', 'time', 'month'])('existing widget today/now defaults remain local and mode-specific for %s', mode => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-03-29T01:30:13.025Z'));
  const date = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const clock = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const expected = mode === 'datetime' ? `${day}T${clock}` : mode === 'time' ? clock : mode === 'month' ? day.slice(0, 7) : day;
  const rendered = render(<DatePickerComponent component={widget({ mode, defaultValue: 'today' })} editMode={false} />);
  expect(rendered.container.querySelector('input')).toHaveValue(expected);
  expect((window as any).appBuilderActionInputs['date-widget']).toBe(expected);
  rendered.rerender(<DatePickerComponent component={widget({ mode, defaultValue: 'now' })} editMode={false} />);
  expect(rendered.container.querySelector('input')).toHaveValue(expected);
  expect((window as any).appBuilderActionInputs['date-widget']).toBe(expected);
});
it('existing required/disabled/readOnly behavior and editMode feedback remain on the widget caller', () => {
  const rendered = render(
    <DatePickerComponent component={widget({ required: 'true', disabled: 'true', readOnly: 'true', helpText: 'Own help' })} editMode={false} />
  );
  const input = rendered.container.querySelector('input')!;
  expect(input).toBeRequired();
  expect(input).toBeDisabled();
  expect(input).toHaveAttribute('readonly');
  expect(screen.getByText('Own help')).toBeVisible();
  expect(input).toHaveAccessibleDescription('Own help');
  expect(input).not.toHaveClass('input-invalid');
  expect(input).not.toHaveAttribute('aria-invalid');
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.blur(input);
  expect(screen.getByRole('alert')).toHaveTextContent('Required field');
  expect(input).toHaveClass('input-invalid');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveAccessibleDescription('Required field');
  expect(screen.queryByText('Own help')).toBeNull();
  expect(document.getElementById(input.getAttribute('aria-describedby')!)).toHaveAttribute('role', 'alert');
  rendered.rerender(<DatePickerComponent component={widget({ required: true, helpText: 'Own help' })} editMode={true} />);
  expect(rendered.container.querySelector('input')).not.toHaveClass('input-invalid');
  expect(screen.getByText('Own help')).toBeVisible();
  expect(input).not.toHaveAttribute('aria-invalid');
  expect(input).toHaveAccessibleDescription('Own help');
  expect(screen.queryByRole('alert')).toBeNull();
});
it('multiple widget instances have distinct stable label associations even when their visible names match', () => {
  const first = { ...widget({ mode: 'datetime', label: 'Observation' }), id: 'first-date' };
  const second = { ...widget({ mode: 'time', label: 'Observation' }), id: 'second-date' };
  const rendered = render(
    <>
      <DatePickerComponent component={first} editMode={false} />
      <DatePickerComponent component={second} editMode={false} />
    </>
  );
  const inputs = screen.getAllByLabelText('Observation');
  expect(inputs).toHaveLength(2);
  const ids = inputs.map(input => input.id);
  expect(ids.every(Boolean)).toBe(true);
  expect(new Set(ids).size).toBe(2);
  for (const input of inputs) expect(input).toHaveAccessibleName('Observation');
  const labels = Array.from(rendered.container.querySelectorAll('label'));
  expect(labels.map(label => label.htmlFor)).toEqual(ids);
  rendered.rerender(
    <>
      <DatePickerComponent component={{ ...first, properties: { ...first.properties, helpText: 'First help' } }} editMode={false} />
      <DatePickerComponent component={second} editMode={false} />
    </>
  );
  expect(screen.getAllByLabelText('Observation').map(input => input.id)).toEqual(ids);
  expect(inputs[0]).toHaveAccessibleDescription('First help');
  expect(inputs[1]).not.toHaveAttribute('aria-describedby');
});
it('correcting a required value restores linked help and removes the obsolete error announcement', () => {
  render(
    <DatePickerComponent component={widget({ label: 'Observation', mode: 'date', required: true, helpText: 'Choose an observed date' })} editMode={false} />
  );
  const input = screen.getByLabelText('Observation *');
  const id = input.id;
  expect(input).toHaveAccessibleName('Observation');
  expect(screen.getByText('*')).toHaveAttribute('aria-hidden', 'true');
  expect(input).toBeRequired();
  expect(input).toHaveAccessibleDescription('Choose an observed date');
  fireEvent.blur(input);
  expect(input).toHaveAccessibleDescription('Required field');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  fireEvent.change(input, { target: { value: '2026-10-14' } });
  expect(input).toHaveAttribute('id', id);
  expect(input).not.toHaveAttribute('aria-invalid');
  expect(input).not.toHaveClass('input-invalid');
  expect(input).toHaveAccessibleDescription('Choose an observed date');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(document.getElementById(`${id}-error`)).toBeNull();
  expect((window as any).appBuilderActionInputs['date-widget']).toBe('2026-10-14');
});
it('property editor still configures all four modes, defaults and mode-specific bounds via existing Builder updates', () => {
  const update = vi.fn();
  const properties = { mode: 'date', defaultValue: 'today', stateName: 'selected-date', min: '2026-10-14', max: '2026-10-15', required: true };
  const rendered = render(<DatePickerProperties component={widget(properties)} containerId="own-container" onUpdateComponent={update} />);
  const select = screen.getByRole('combobox');
  expect(Array.from((select as HTMLSelectElement).options).map(option => option.value)).toEqual(['date', 'datetime', 'time', 'month']);
  for (const mode of ['datetime', 'time', 'month', 'date']) {
    fireEvent.change(select, { target: { value: mode } });
    expect(update).toHaveBeenLastCalledWith('date-widget', 'own-container', { properties: { ...properties, mode } });
    rendered.rerender(<DatePickerProperties component={widget({ ...properties, mode })} containerId="own-container" onUpdateComponent={update} />);
    const type = mode === 'datetime' ? 'datetime-local' : mode;
    const bounds = rendered.container.querySelectorAll(`input[type="${type}"]`);
    expect(bounds).toHaveLength(2);
    expect(screen.getByDisplayValue('today')).toBeVisible();
  }
  const bounds = rendered.container.querySelectorAll('input[type="date"]');
  fireEvent.change(bounds[0], { target: { value: '2026-10-13' } });
  expect(update).toHaveBeenLastCalledWith('date-widget', 'own-container', { properties: { ...properties, min: '2026-10-13' } });
  fireEvent.change(bounds[1], { target: { value: '2026-10-16' } });
  expect(update).toHaveBeenLastCalledWith('date-widget', 'own-container', { properties: { ...properties, max: '2026-10-16' } });
});
