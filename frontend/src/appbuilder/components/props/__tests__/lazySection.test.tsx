import React, { useEffect } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { PropSection, PropsSearchContext } from '..';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options: any = {}) => String(options.defaultValue ?? key) }) }));
afterEach(() => window.localStorage.clear());

/** Stands for content that loads from the server when it mounts (column detection, catalogues). */
const Loader: React.FC<{ onMount: () => void }> = ({ onMount }) => {
  useEffect(onMount, []);
  return (
    <label>
      Loaded field
      <input />
    </label>
  );
};

describe('PropSection lazy', () => {
  it('does not mount server-loading content while collapsed, mounts it on opening and keeps it mounted', () => {
    const mount = vi.fn();
    render(
      <PropSection id="t.lazy" title="Columns" lazy>
        <Loader onMount={mount} />
      </PropSection>
    );
    expect(mount).not.toHaveBeenCalled();
    const header = screen.getByRole('button', { name: 'Columns' });
    fireEvent.click(header);
    expect(mount).toHaveBeenCalledTimes(1);
    fireEvent.click(header);
    // collapsed again: still mounted (hidden), so state and loaded data survive
    expect(screen.getByLabelText('Loaded field', { selector: 'input' })).not.toBeVisible();
    expect(mount).toHaveBeenCalledTimes(1);
  });

  it('mounts while a settings search runs, so the search reaches fields of a collapsed section', () => {
    const mount = vi.fn();
    render(
      <PropsSearchContext.Provider value="loaded">
        <PropSection id="t.lazy2" title="Columns" lazy>
          <Loader onMount={mount} />
        </PropSection>
      </PropsSearchContext.Provider>
    );
    expect(mount).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Loaded field', { selector: 'input' })).toBeInTheDocument();
  });

  it('eager sections (default) keep their fields in the document while collapsed', () => {
    render(
      <PropSection id="t.eager" title="General">
        <label>
          Row limit
          <input />
        </label>
      </PropSection>
    );
    expect(screen.getByLabelText('Row limit', { selector: 'input' })).toBeInTheDocument();
  });
});
