import React from 'react';
import { render, fireEvent } from '@testing-library/react';
const state = vi.hoisted(() => ({ t: (k: string, o: any) => o?.defaultValue || k }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: state.t }) }));
vi.mock('../../hooks/usePageData', () => ({ usePageQueryNames: () => ['record', 'parent'], usePageQuery: () => ({ data: [] }) }));
import { CountryContextModule } from '../countrycontext';
import { RecordTimelineModule } from '../recordtimeline';
import { RecordSummaryModule } from '../recordsummary';
import { registerModule, getComponentModule } from '../registry';
test.each([CountryContextModule, RecordTimelineModule, RecordSummaryModule])(
  '$type is a registered Builder module with serializable editable configuration',
  module => {
    registerModule(module);
    expect(getComponentModule(module.type)).toBeDefined();
    const component: any = JSON.parse(JSON.stringify(module.createNew()));
    component.properties.retained = 'unchanged';
    const update = vi.fn();
    const r = render(module.renderProperties({ component, containerId: 'container', onUpdateComponent: update }));
    fireEvent.click(r.getAllByRole('button', { name: 'Advanced JSON' })[0]);
    const area = r.container.querySelector('textarea')!;
    const fields = '[{"field":"actual_column","label":"Actual source"}]';
    fireEvent.change(area, { target: { value: fields } });
    expect(update).toHaveBeenLastCalledWith(component.id, 'container', {
      properties: expect.objectContaining({
        retained: 'unchanged',
        [module.type === 'countrycontext' ? 'roles' : module.type === 'recordtimeline' ? 'milestones' : 'fields']: fields
      })
    });
    const select = r.getByLabelText('Page query');
    fireEvent.change(select, { target: { value: 'record' } });
    expect(update).toHaveBeenLastCalledWith(component.id, 'container', { properties: expect.objectContaining({ queryName: 'record' }) });
    fireEvent.change(r.getByLabelText('Required parent query (optional)'), { target: { value: 'parent' } });
    expect(update).toHaveBeenLastCalledWith(component.id, 'container', { properties: expect.objectContaining({ requiredQuery: 'parent' }) });
    r.unmount();
  }
);

test('summary grid limit is configurable without replacing field or source configuration', () => {
  const component: any = {
    ...RecordSummaryModule.createNew(),
    properties: { queryName: 'observations', fields: '[{"field":"native_score","label":"Score","type":"text"}]', variant: 'grid', minFieldWidth: '200' }
  };
  const update = vi.fn();
  const r = render(RecordSummaryModule.renderProperties({ component, containerId: 'scores', onUpdateComponent: update }));
  const columns = r.getByLabelText('Maximum columns (grid)');
  fireEvent.change(columns, { target: { value: '3' } });
  expect(update).toHaveBeenLastCalledWith(component.id, 'scores', { properties: { ...component.properties, maxColumns: '3' } });
  fireEvent.change(columns, { target: { value: '' } });
  expect(update).toHaveBeenLastCalledWith(component.id, 'scores', { properties: { ...component.properties, maxColumns: '' } });
});
