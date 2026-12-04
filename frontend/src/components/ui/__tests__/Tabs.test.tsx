import React, { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { LanguageTabs } from '../Tabs';

const Probe = () => {
  const [active, setActive] = useState('en');
  return <LanguageTabs idBase="t" active={active} onChange={setActive} state={{ fr: 'missing' }}
                       labels={{ tabs: 'Languages', default: 'default', missing: 'missing', stale: 'outdated' }}
                       languages={[{ code: 'en', name: 'English', isDefault: true }, { code: 'fr', name: 'Français', isDefault: false }]} />;
};

it('walks with the arrow keys and marks the default and the missing language', () => {
  render(<Probe />);
  const [en, fr] = screen.getAllByRole('tab');
  expect(screen.getByRole('tablist', { name: 'Languages' })).toBeInTheDocument();
  expect(en).toHaveTextContent('Englishdefault');
  expect(fr).toHaveTextContent('missing');
  expect(fr).toHaveAttribute('tabindex', '-1');
  fireEvent.keyDown(en, { key: 'ArrowRight' });
  expect(fr).toHaveAttribute('aria-selected', 'true');
  expect(document.activeElement).toBe(fr);
  fireEvent.keyDown(fr, { key: 'Home' });
  expect(en).toHaveAttribute('aria-selected', 'true');
});
