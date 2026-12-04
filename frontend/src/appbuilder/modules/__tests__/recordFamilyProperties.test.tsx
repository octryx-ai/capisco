import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { RecordSummaryModule } from '../recordsummary';
import { CountryContextModule } from '../countrycontext';
import { SignalListModule } from '../signallist';
import { ReferenceComparisonModule } from '../referencecomparison';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, o: any = {}) =>
  String(o?.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_m, name) => String(o?.[name] ?? '')) }) }));
vi.mock('../../hooks/usePageData', () => ({ usePageQueryNames: () => [], usePageQuery: () => ({ data: [] }) }));
afterEach(() => window.localStorage.clear());

const renderPanel = (module: any, properties: Record<string, any>) => {
  const component = { ...module.createNew(), id: 'w', properties: { ...module.createNew().properties, ...properties, retained: 'kept' } };
  const update = vi.fn();
  render(module.renderProperties({ component, containerId: 'c', onUpdateComponent: update }));
  const last = () => update.mock.calls.at(-1)![2].properties;
  return { update, last };
};

describe('record family settings on the primitives write exactly the stored formats', () => {
  it('record summary: hideEmpty boolean, density and notice display strings, column limit string', () => {
    const { last } = renderPanel(RecordSummaryModule, {});
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hide empty fields' }));
    expect(last()).toMatchObject({ hideEmpty: true, retained: 'kept' });
    fireEvent.click(screen.getByRole('radio', { name: 'Compact' }));
    expect(last().density).toBe('compact');
    fireEvent.click(screen.getByRole('radio', { name: 'Collapsed' }));
    expect(last().sourceNoticePresentation).toBe('details');
    fireEvent.change(screen.getByLabelText('Minimum field width'), { target: { value: '180' } });
    expect(last().minFieldWidth).toBe('180');
  });

  it('record summary: the collapsed display card summarises layout, density and empty handling', () => {
    renderPanel(RecordSummaryModule, { variant: 'rows', density: 'compact', hideEmpty: true });
    expect(screen.getByRole('button', { name: 'Fields & display' })).toHaveAccessibleDescription('');
    fireEvent.click(screen.getByRole('button', { name: 'Fields & display' })); // open by default -> collapse
    expect(screen.getByRole('button', { name: 'Fields & display' })).toHaveAccessibleDescription('Label/value rows · Compact · hides empty');
  });

  it('country context: map height and labels keep number and boolean types', () => {
    const { last } = renderPanel(CountryContextModule, {});
    fireEvent.change(screen.getByLabelText('Map height'), { target: { value: '320' } });
    expect(last().mapHeight).toBe(320);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show ISO country codes' }));
    expect(last().showLabels).toBe(true);
  });

  it('indicator list: tone and placement strings, visible count as a number', () => {
    const { last } = renderPanel(SignalListModule, {});
    fireEvent.click(screen.getByRole('radio', { name: 'Warning' }));
    expect(last().tone).toBe('concern');
    fireEvent.click(screen.getByRole('radio', { name: 'Footer' }));
    expect(last().sourcePlacement).toBe('footer');
    fireEvent.change(screen.getByLabelText('Visible entries before expanding'), { target: { value: '3' } });
    expect(last().maxVisible).toBe(3);
  });

  it('reference comparison: minimum count stays a string', () => {
    const { last } = renderPanel(ReferenceComparisonModule, {});
    fireEvent.change(screen.getByDisplayValue('5'), { target: { value: '7' } });
    expect(last()).toMatchObject({ minimumCount: '7', retained: 'kept' });
  });
});
