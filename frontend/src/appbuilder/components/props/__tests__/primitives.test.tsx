import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ColorField, PropField, PropSection, SegmentedControl, ToggleField } from '..';
import { swatchColour } from '../ColorField';
import { breakStorage } from './breakStorage';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options: any = {}) =>
  String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) => String(options[name] ?? '')) }) }));

afterEach(() => { vi.restoreAllMocks(); window.localStorage.clear(); });


describe('PropField', () => {
  it('binds the label to the control and announces hint and error as its description', () => {
    const { rerender } = render(<PropField label="Row limit" hint="Empty = 1000"><input /></PropField>);
    const control = screen.getByLabelText('Row limit');
    expect(control.tagName).toBe('INPUT');
    expect(control).toHaveAccessibleDescription('Empty = 1000');
    expect(control).not.toHaveAttribute('aria-invalid');

    rerender(<PropField label="Row limit" hint="Empty = 1000" error="Must be a number"><input /></PropField>);
    expect(screen.getByLabelText('Row limit')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Row limit')).toHaveAccessibleDescription('Must be a number');
    expect(screen.getByRole('alert')).toHaveTextContent('Must be a number');
  });

  it('keeps an id the control already has, so existing links to it stay valid', () => {
    render(<PropField label="Title/Text" id="properties-content-x"><input /></PropField>);
    expect(screen.getByLabelText('Title/Text')).toHaveAttribute('id', 'properties-content-x');
  });
});

describe('PropSection', () => {
  const section = (props: Partial<React.ComponentProps<typeof PropSection>> = {}) => (
    <PropSection id="test.data" title="Data" summary="Query tickets · 1000 rows" {...props}>
      <PropField label="Page query"><input /></PropField>
    </PropSection>
  );

  it('is a button named exactly by its title; the summary is shown while collapsed and offered as description', () => {
    render(section());
    const header = screen.getByRole('button', { name: 'Data' });
    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(header).toHaveAccessibleDescription('Query tickets · 1000 rows');
    expect(screen.getByText('Query tickets · 1000 rows')).toBeVisible();
    // Collapsed bodies stay mounted (widget state survives) but are hidden.
    expect(screen.getByLabelText('Page query')).not.toBeVisible();
    expect(screen.getByRole('group', { name: 'Data' })).toBeInTheDocument();

    fireEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Page query')).toBeVisible();
    expect(screen.queryByText('Query tickets · 1000 rows')).not.toBeInTheDocument();
    expect(document.getElementById(header.getAttribute('aria-controls')!)).toContainElement(screen.getByLabelText('Page query'));
  });

  it('remembers the open state per section key', () => {
    const first = render(section());
    fireEvent.click(screen.getByRole('button', { name: 'Data' }));
    first.unmount();
    render(<>{section()}{section({ id: 'other.data', title: 'Other' })}</>);
    expect(screen.getByRole('button', { name: 'Data' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Other' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('works without browser storage (blocked or throwing) and falls back to the default', () => {
    breakStorage();
    render(section({ defaultOpen: true }));
    const header = screen.getByRole('button', { name: 'Data' });
    expect(header).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('SegmentedControl, ToggleField, ColorField', () => {
  it('SegmentedControl is a radio group with a checked option and reports the chosen value', () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Alignment" value="center" onChange={onChange}
      options={[{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }]} />);
    expect(screen.getByRole('radiogroup', { name: 'Alignment' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Centre' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Left' })).not.toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Right' }));
    expect(onChange).toHaveBeenCalledWith('right');
  });

  it('SegmentedControl options with abbreviated labels keep a full accessible name', () => {
    render(<SegmentedControl label="Heading level" value="h2" onChange={vi.fn()}
      options={[{ value: 'h1', label: 'H1', ariaLabel: 'Heading 1 (H1)' }, { value: 'h2', label: 'H2', ariaLabel: 'Heading 2 (H2)' }]} />);
    expect(screen.getByRole('radio', { name: 'Heading 2 (H2)' })).toBeChecked();
  });

  it('ToggleField is a labelled checkbox', () => {
    const onChange = vi.fn();
    render(<ToggleField label="Hide when empty" checked={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hide when empty' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('ColorField writes from the swatch and from the text field; non-hex values keep a valid swatch', () => {
    const onChange = vi.fn();
    function Harness() {
      const [value, setValue] = useState('var(--apb-primary, #2f5ba8)');
      return <ColorField label="Icon colour" value={value} fallback="#2f5ba8" onChange={next => { onChange(next); setValue(next); }} />;
    }
    render(<Harness />);
    const text = screen.getByLabelText('Icon colour');
    expect(text).toHaveValue('var(--apb-primary, #2f5ba8)');
    expect(screen.getByLabelText('Icon colour - colour picker')).toHaveValue('#2f5ba8');
    fireEvent.change(text, { target: { value: '#abc' } });
    expect(onChange).toHaveBeenLastCalledWith('#abc');
    expect(screen.getByLabelText('Icon colour - colour picker')).toHaveValue('#aabbcc');
    fireEvent.input(screen.getByLabelText('Icon colour - colour picker'), { target: { value: '#112233' } });
    expect(onChange).toHaveBeenLastCalledWith('#112233');
    expect(swatchColour('', 'not-a-colour')).toBe('#000000');
  });
});
