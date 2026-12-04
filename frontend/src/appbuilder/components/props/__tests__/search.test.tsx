import React, { useRef, useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { PropField, PropRow, PropSection, PropsSearchContext, PropsSearchField, usePropsSearch } from '..';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options: any = {}) =>
  String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) => String(options[name] ?? '')) }) }));

afterEach(() => window.localStorage.clear());

/** The frame's search wiring around a widget panel made of new sections and one legacy block. */
function Panel() {
  const [query, setQuery] = useState('');
  const body = useRef<HTMLDivElement>(null);
  const matches = usePropsSearch(body, query);
  return <>
    <PropsSearchField value={query} onChange={setQuery} />
    <PropsSearchContext.Provider value={query}>
      <div ref={body}>
        <PropSection id="t.data" title="Data" summary="tickets">
          <PropField label="Page query"><select><option>tickets</option></select></PropField>
          <PropRow cols={2}>
            <PropField label="Row limit"><input /></PropField>
            <PropField label="Selection source"><input /></PropField>
          </PropRow>
        </PropSection>
        <PropSection id="t.look" title="Appearance">
          <PropField label="Value colour"><input /></PropField>
        </PropSection>
        <PropSection id="t.legacy" title="Settings" defaultOpen>
          <div data-props-legacy>
            <div><label>Legacy height (px)</label><input aria-label="Legacy height (px)" /></div>
            <div><label>Empty text</label><input aria-label="Empty text" /></div>
          </div>
        </PropSection>
      </div>
    </PropsSearchContext.Provider>
    {matches === 0 && <p role="status">nothing</p>}
  </>;
}

const search = (text: string) => fireEvent.change(screen.getByRole('searchbox', { name: 'Search settings…' }), { target: { value: text } });

it('shows only matching fields, expands their collapsed section and hides sections without a match', () => {
  render(<Panel />);
  expect(screen.getByLabelText('Row limit')).not.toBeVisible();

  search('limit');
  expect(screen.getByRole('button', { name: 'Data' })).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByLabelText('Row limit')).toBeVisible();
  expect(screen.getByLabelText('Page query')).not.toBeVisible();
  expect(screen.getByLabelText('Selection source')).not.toBeVisible();
  expect(screen.getByRole('button', { name: 'Data', hidden: true })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Appearance' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Settings' })).toBeNull();
});

it('searches inside legacy panels block by block and matches section titles as a whole', () => {
  render(<Panel />);
  search('HEIGHT');
  expect(screen.getByLabelText('Legacy height (px)')).toBeVisible();
  expect(screen.getByLabelText('Empty text')).not.toBeVisible();

  search('appearance');
  expect(screen.getByLabelText('Value colour')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Data' })).toBeNull();
});

it('says when nothing matches and restores the panel exactly when the search is cleared', () => {
  render(<Panel />);
  search('no such setting');
  expect(screen.getByRole('status')).toHaveTextContent('nothing');

  search('');
  expect(screen.queryByRole('status')).toBeNull();
  // Back to the remembered state: Data collapsed again, all its fields present.
  expect(screen.getByRole('button', { name: 'Data' })).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByRole('button', { name: 'Appearance' })).toBeVisible();
  expect(screen.getByLabelText('Empty text')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Data' }));
  expect(screen.getByLabelText('Page query')).toBeVisible();
  expect(screen.getByLabelText('Selection source')).toBeVisible();
});

it('Escape in the search field clears the search', () => {
  render(<Panel />);
  search('limit');
  fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' });
  expect(screen.getByRole('searchbox')).toHaveValue('');
  expect(screen.getByRole('button', { name: 'Appearance' })).toBeVisible();
});
