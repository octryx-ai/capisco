import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { DetailPanel } from '../DetailPanel';
const locale = vi.hoisted(() => ({ de: true }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: any) => (key === 'comments.history' ? (locale.de ? 'Verlauf' : 'History') : options?.defaultValue || key)
  })
}));
afterEach(cleanup);
it('uses the configured translated title while retaining shared group identity and all widget bindings', () => {
  const tiles: any[] = [
    { id: 'a', type: 'text', properties: { disclosureGroup: 'stable-group', collapsible: true, queryName: 'comments' } },
    {
      id: 'b',
      type: 'text',
      properties: {
        disclosureGroup: 'stable-group',
        disclosureTitle: 't:comments.history',
        collapsible: true,
        entityKey: 'record',
        entityValue: '${param.event_id}'
      }
    }
  ];
  const before = structuredClone(tiles);
  const renderTile = vi.fn(tile => <div>{tile.id}</div>);
  const page = render(<DetailPanel tiles={tiles} renderTile={renderTile} />);
  expect(screen.getByText('Verlauf')).toBeInTheDocument();
  expect(page.container.querySelectorAll('details')).toHaveLength(1);
  expect(renderTile.mock.calls.map(([tile]) => tile.properties)).toEqual(tiles.map(tile => ({ ...tile.properties, collapsible: false })));
  expect(tiles).toEqual(before);
  locale.de = false;
  page.rerender(<DetailPanel tiles={tiles} renderTile={renderTile} />);
  expect(screen.getByText('History')).toBeInTheDocument();
  page.rerender(<DetailPanel tiles={[{ ...tiles[0], properties: { disclosureGroup: 'Fallback title' } }]} renderTile={renderTile} />);
  expect(screen.getByText('Fallback title')).toBeInTheDocument();
});
