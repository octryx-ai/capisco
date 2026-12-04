import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { CountryHistoryModule } from './index';
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../../hooks/usePageData', () => ({ usePageQueryNames: () => ['countryObservations'] }));
test('source, field names and map size are editable through normal Builder properties', () => {
  const update = vi.fn();
  const component = { ...CountryHistoryModule.createNew(), properties: { countryField: 'country', queryName: 'countryObservations', mapHeight: '310' } } as any;
  const Properties = () => CountryHistoryModule.renderProperties({ component, containerId: 'container', onUpdateComponent: update });
  const view = render(<Properties />);
  fireEvent.change(view.getByLabelText('countryHistory.config.mapHeight'), { target: { value: '420' } });
  expect(update).toHaveBeenLastCalledWith(component.id, 'container', { properties: { ...component.properties, mapHeight: '420' } });
  fireEvent.change(view.getByLabelText('countryHistory.config.countryField'), { target: { value: 'billing_country' } });
  expect(update).toHaveBeenLastCalledWith(component.id, 'container', { properties: { ...component.properties, countryField: 'billing_country' } });
});
