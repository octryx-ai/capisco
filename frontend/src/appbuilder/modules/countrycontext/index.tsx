import { Map } from 'lucide-react';
import { ComponentModule, WIDGET_TITLE_FIELD } from '../registry';
import { CountryContextComponent } from './CountryContextComponent';
import { CountryContextProperties } from './CountryContextProperties';
export const CountryContextModule: ComponentModule = {
  type: 'countrycontext',
  label: 'Country context',
  icon: <Map size={20} />,
  category: 'Data',
  sectionedProperties: true,
  contentField: WIDGET_TITLE_FIELD,
  render: p => <CountryContextComponent {...p} />,
  renderProperties: p => <CountryContextProperties {...p} />,
  createNew: () => ({
    id: `countrycontext-${Date.now()}`,
    type: 'countrycontext',
    content: 'Country-level context',
    properties: {
      queryName: '',
      listenTo: 'capiscoSelectedRow',
      referenceListId: '',
      roles: JSON.stringify([
        { label: 'Origin country', field: 'country' },
        { label: 'Partner country', field: 'partner_country' }
      ])
    }
  })
};
