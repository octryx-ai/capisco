import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ConfusionProperties } from '../confusion/ConfusionProperties';
import { ImageProperties } from '../image/ImageProperties';
import { KeyValueProperties } from '../keyvalue/KeyValueProperties';
import { CodeViewerProperties } from '../codeviewer/CodeViewerProperties';
import { RocProperties } from '../roc/RocProperties';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o: any = {}) =>
  String(o?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, name) => String(o?.[name] ?? '')) }) }));
vi.mock('../../hooks/usePageData', () => ({ usePageQueryNames: () => [], usePageQuery: () => ({ data: [] }) }));
afterEach(() => window.localStorage.clear());

const renderPanel = (Panel: React.FC<any>, properties: Record<string, any>, extra: Record<string, any> = {}) => {
  const component = { id: 'w', type: 'x', properties: { ...properties, retained: 'kept' }, ...extra };
  const update = vi.fn();
  render(<Panel component={component} containerId="c" onUpdateComponent={update} />);
  const last = () => update.mock.calls.at(-1)![2];
  return { last };
};
const summaryOf = (title: string) => screen.getByRole('button', { name: title }).getAttribute('aria-describedby')
  ? document.getElementById(screen.getByRole('button', { name: title }).getAttribute('aria-describedby')!)!.textContent : null;

describe('evaluation and record panels on the spec cards write the stored formats', () => {
  it('confusion: slider switch as "true"/"false" strings, fields as typed text, row limit via the data card', () => {
    const { last } = renderPanel(ConfusionProperties, {});
    fireEvent.click(screen.getByRole('button', { name: 'Interaction' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Threshold adjustable in the widget (slider)' }));
    expect(last().properties).toMatchObject({ allowThresholdChange: 'true', retained: 'kept' });
    fireEvent.change(screen.getByLabelText('Threshold'), { target: { value: '0.7' } });
    expect(last().properties.threshold).toBe('0.7');
    fireEvent.change(screen.getByLabelText('Row limit'), { target: { value: '5000' } });
    expect(last().properties.dataLimit).toBe('5000');
  });

  it('confusion: the collapsed interaction card summarises the slider; complete cells show the precedence warning', () => {
    renderPanel(ConfusionProperties, { allowThresholdChange: 'true', thresholdMin: '0.2', thresholdMax: '0.9', stateName: 'cutoff',
      tpField: 'tp', fpField: 'fp', fnField: 'fn', tnField: 'tn' });
    expect(summaryOf('Interaction')).toBe('Slider 0.2–0.9 · cutoff');
    expect(screen.getByText(/Pre-computed cells are set/)).toBeInTheDocument();
  });

  it('image: the two switches keep writing booleans, fit stays a string', () => {
    const { last } = renderPanel(ImageProperties, { showOriginal: 'true' });
    fireEvent.click(screen.getByRole('button', { name: 'Display' }));
    expect(screen.getByRole('checkbox', { name: 'Offer "view original size"' })).toBeChecked();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hide when there is no image' }));
    expect(last().properties.hideWhenEmpty).toBe(true);
    fireEvent.change(screen.getByLabelText('Fit'), { target: { value: 'cover' } });
    expect(last().properties.fit).toBe('cover');
  });

  it('key/value: plain names in the field list stay plain when another row is edited; empty list = all fields', () => {
    const { last } = renderPanel(KeyValueProperties, { fields: '[{"field":"amount","label":"Amount"},"product_brand"]' });
    expect(summaryOf('Fields')).toBeNull(); // open by default: no summary
    fireEvent.click(screen.getByRole('button', { name: 'Amount' }));
    fireEvent.change(screen.getAllByLabelText('Label')[0], { target: { value: 'Total' } });
    expect(JSON.parse(last().properties.fields)).toEqual([{ field: 'amount', label: 'Total' }, 'product_brand']);
  });

  it('code viewer: fixed content falls back to the widget text and is saved to properties.code', () => {
    const { last } = renderPanel(CodeViewerProperties, {}, { content: 'a: 1' });
    const area = screen.getByLabelText('Fixed content (with ${field} placeholders)');
    expect(area).toHaveValue('a: 1');
    fireEvent.change(area, { target: { value: 'a: 2' } });
    expect(last().properties.code).toBe('a: 2');
  });

  it('roc: legacy mode shows the raw-data fields, observed mode the axes card instead', () => {
    renderPanel(RocProperties, { curveMode: 'legacy', fprField: 'fpr', tprField: 'tpr' });
    expect(screen.getByLabelText('Label field')).toBeInTheDocument();
    expect(screen.getByText(/Pre-computed points are set/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Axes' })).toBeNull();
  });
});
