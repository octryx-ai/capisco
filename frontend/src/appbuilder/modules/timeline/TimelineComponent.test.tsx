import React from 'react';
import { render } from '@testing-library/react';
import { TimelineComponent } from './TimelineComponent';
vi.mock('../../hooks/usePageData', () => ({
  usePageQuery: () => ({
    exists: true,
    loading: false,
    error: null,
    truncated: false,
    data: [{ at: '2026-10-19T12:00:00Z', title: 't:ticket.created', detail: 't:ticket.source' }]
  })
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'de' } }) }));
vi.mock('i18next', () => ({
  default: {
    t: (key: string, opts: any) => ({ 'ticket.created': 'Ticket créé', 'ticket.source': 'Événement source enregistré' })[key] || opts?.defaultValue || key
  }
}));
test('stored event codes resolve explicit translation keys for title and description', () => {
  const view = render(
    <TimelineComponent
      component={{ id: 'events', type: 'timeline', properties: { queryName: 'events', timeField: 'at', titleField: 'title', textField: 'detail' } }}
      editMode={false}
    />
  );
  expect(view.getByText('Ticket créé')).toBeVisible();
  expect(view.getByText('Événement source enregistré')).toBeVisible();
  expect(view.container.textContent).not.toContain('t:ticket.');
});
