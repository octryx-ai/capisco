/** The treemap legend shows the colours a colorMap pins, like the tiles. */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { TreemapComponent } from '../TreemapComponent';
import { PageQueryOverrideContext } from '../../../hooks/usePageData';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: any) => o?.defaultValue ?? k }) }));
vi.mock('recharts', async () => {
  const real: any = await vi.importActual('recharts');
  return { ...real, ResponsiveContainer: ({ children }: any) => React.cloneElement(children, { width: 600, height: 300 }) };
});
afterEach(cleanup);

test('legend entries take the pinned colour', () => {
  render(
    <PageQueryOverrideContext.Provider value={{ q: { data: [{ site: 'North', m: 'a', n: 5 }, { site: 'South', m: 'b', n: 3 }], isLoading: false, error: null, lastRun: 'now' } as any }}>
      <TreemapComponent
        editMode={false}
        component={{ id: 't', type: 'treemap', content: 'Hits', properties: { queryName: 'q', labelField: 'm', valueField: 'n', groupField: 'site',
          colorMap: '{"South":"#526984"}' } } as any}
      />
    </PageQueryOverrideContext.Provider>
  );
  const swatches = screen.getAllByText('South').map(el => el.querySelector('span')?.getAttribute('style') || '').filter(Boolean);
  expect(swatches.some(style => /82, 105, 132|#526984/i.test(style))).toBe(true);
});
