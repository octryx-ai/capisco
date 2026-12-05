/**
 * Notes under a chart ("2 self references (source = target) were skipped.") could not be switched off. With
 * showNotes 'false' they leave the drawing and live in the title tooltip instead; without the switch nothing changes.
 */
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { getComponentModule, registerModule } from '../../registry';
import { PageQueryOverrideContext } from '../../../hooks/usePageData';
import { SankeyModule } from '../index';

registerModule(SankeyModule);

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, o?: any) => String(o?.defaultValue ?? k).replace('{{n}}', o?.n ?? '') })
}));
afterEach(cleanup);

const ROWS = [
  { from: 'Intake', to: 'Review', n: 5 },
  { from: 'Review', to: 'Done', n: 4 },
  { from: 'Review', to: 'Review', n: 2 }
];
const NOTE = '1 self references (source = target) were skipped.';

const draw = (properties: Record<string, unknown>) =>
  render(
    <PageQueryOverrideContext.Provider value={{ q: { data: ROWS, isLoading: false, error: null, lastRun: 'now' } as any }}>
      {getComponentModule('sankey')!.render({
        component: { id: 's', type: 'sankey', content: 'Flow', properties: { queryName: 'q', sourceField: 'from', targetField: 'to', valueField: 'n', ...properties } } as any,
        editMode: false
      })}
    </PageQueryOverrideContext.Provider>
  );

test('the note keeps its own line by default', () => {
  draw({});
  expect(screen.getByText(NOTE)).toBeTruthy();
});

test("showNotes 'false' moves the note into the title tooltip", () => {
  draw({ showNotes: 'false' });
  expect(screen.queryByText(NOTE)).toBeNull();
  expect(screen.getByText('Flow').getAttribute('title')).toContain(NOTE);
});
