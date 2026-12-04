import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PageHeader, Segmented } from '../Layout';

it('draws the compact header: title, count, the description on demand, search and actions', () => {
  const onSearch = vi.fn();
  render(
    <PageHeader eyebrow="System" title="Roles" description="What roles are for." count={12}
                search={{ value: '', onChange: onSearch, placeholder: 'Search roles' }}>
      <button type="button" className="btn-primary btn-sm">Add role</button>
    </PageHeader>
  );
  const h1 = screen.getByRole('heading', { level: 1, name: 'Roles' });
  // The sentence stays reachable (screen reader + tooltip) but is no paragraph under the title.
  expect(h1).toHaveAccessibleDescription('What roles are for.');
  expect(screen.queryByText('System')).toBeNull();
  expect(screen.getByText('12')).toHaveClass('cx-badge');
  fireEvent.change(screen.getByLabelText('Search roles'), { target: { value: 'adm' } });
  expect(onSearch).toHaveBeenCalledWith('adm');
  expect(screen.getByRole('button', { name: 'Add role' }).closest('.cx-header__controls')).not.toBeNull();
});

it('leads with a breadcrumb that goes back', () => {
  const back = vi.fn();
  render(<PageHeader breadcrumb={[{ label: 'Lists', onClick: back }]} title="Product Allowlist" />);
  expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Lists' }));
  expect(back).toHaveBeenCalled();
});

it('segmented filter marks the chosen option', () => {
  const onChange = vi.fn();
  render(<Segmented ariaLabel="Status" value="all" onChange={onChange}
                    options={[{ value: 'all', label: 'All' }, { value: 'active', label: 'Active' }]} />);
  expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Active' }));
  expect(onChange).toHaveBeenCalledWith('active');
});
