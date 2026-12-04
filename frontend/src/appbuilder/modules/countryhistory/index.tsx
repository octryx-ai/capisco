import { Globe2 } from 'lucide-react';
import type { ComponentModule } from '../registry';
import { WIDGET_TITLE_FIELD } from '../registry';
import { CountryHistoryComponent } from './CountryHistoryComponent';
import { CountryHistoryProperties } from './CountryHistoryProperties';

export const CountryHistoryModule: ComponentModule = {
  type: 'countryhistory',
  label: 'Country history',
  icon: <Globe2 size={20} />,
  category: 'Data',
  contentField: WIDGET_TITLE_FIELD,
  render: p => <CountryHistoryComponent {...p} />,
  renderProperties: p => <CountryHistoryProperties {...p} />,
  sectionedProperties: true,
  createNew: () => ({
    id: `countryhistory-${Date.now()}`,
    type: 'countryhistory',
    content: 't:countryHistory.title',
    properties: {
      queryName: '',
      countryField: 'country',
      timeField: 'observed_at',
      observationIdField: 'observation_id',
      roleField: 'role',
      timeZone: 'UTC',
      mapHeight: '310'
    }
  })
};
