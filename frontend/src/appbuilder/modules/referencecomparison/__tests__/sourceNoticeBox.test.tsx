/** The comparison always drew its notice box, so an empty sourceNotice left a blank bar under the values. */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { ReferenceComparison } from '../index';
import { PageQueryOverrideContext } from '../../../hooks/usePageData';

const translate = vi.hoisted(() => (k: string, o?: any) => o?.defaultValue ?? k);
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: translate }) }));
afterEach(cleanup);

const ROW = { current_value: 120, reference_value: 100, reference_count: 8 };
const draw = (sourceNotice?: string) =>
  render(
    <PageQueryOverrideContext.Provider value={{ q: { data: [ROW], isLoading: false, error: null, lastRun: 'now' } as any }}>
      <ReferenceComparison
        editMode={false}
        component={{ id: 'r', type: 'referencecomparison', content: 'Against peers', properties: { queryName: 'q', minimumCount: '5', fields: '[]', sourceNotice } } as any}
      />
    </PageQueryOverrideContext.Provider>
  );

test('no notice text, no notice box', () => {
  for (const notice of ['', '  ', undefined]) {
    expect(draw(notice).container.querySelector('.apb-source-notice')).toBeNull();
    cleanup();
  }
});

test('a notice text keeps its box', () => {
  expect(draw('28-day averages').container.querySelector('.apb-source-notice')?.textContent).toBe('28-day averages');
});
