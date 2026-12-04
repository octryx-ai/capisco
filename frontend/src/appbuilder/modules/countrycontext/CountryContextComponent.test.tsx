import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { CountryContextComponent } from './CountryContextComponent';
const state = vi.hoisted(() => ({
  row: { country: 392 },
  t: (key: string, options: any) => (key === 'workbench.caption.origin_country' ? 'Origin country' : options?.defaultValue || key)
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: state.t }) }));
vi.mock('../../hooks/useRecordSource', () => ({ useRecordSource: () => ({ row: state.row, loading: false, emptyText: 'None' }) }));
vi.mock('../../assets/countries.json', () => ({
  default: [{ id: 'JPN', name: 'Japan', aliases: ['392', 'JP', 'JPN'], path: 'M0 0 L1 0 L1 1 Z', bounds: [0, 0, 1, 1] }]
}));
test('configured country captions resolve in both legend and accessible SVG tooltip', async () => {
  const r = render(
    <CountryContextComponent
      component={{
        id: 'map',
        type: 'countrycontext',
        properties: { roles: '[{"field":"country","label":"t:workbench.caption.origin_country"}]', showLabels: true }
      }}
      editMode={false}
    />
  );
  await waitFor(() => expect(r.getByRole('button', { name: /Origin country/ })).toBeVisible());
  expect(r.container.querySelector('svg title')).toHaveTextContent('Japan · Origin country');
  expect(r.container.querySelector('svg title')).not.toHaveTextContent('workbench.caption');
  expect(r.container.querySelector('svg text')).toHaveTextContent('JP');
});
