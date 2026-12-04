import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ButtonProperties } from '../ButtonProperties';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en' },
    t: (key: string, options: any = {}) => String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) => String(options[name] ?? ''))
  })
}));
vi.mock('../../../../context/AuthContext', () => ({ useAuth: () => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }) }));
vi.mock('../../../../services/WorkflowService', () => ({
  default: class {
    getAllWorkflows() {
      return Promise.resolve([{ id: 7, name: 'Approve order' }]);
    }
  }
}));
afterEach(() => window.localStorage.clear());

const button = { id: 'b', type: 'button', content: 'Run', properties: { navigateTo: '235', style: { variant: 'ghost', flat: false, icon: 'Play' } } } as any;
const draw = (component = button) => {
  const onUpdateComponent = vi.fn();
  render(<ButtonProperties component={component} containerId="c" onUpdateComponent={onUpdateComponent} />);
  return onUpdateComponent;
};
const open = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('groups the settings into sections with summaries; the actions start collapsed', async () => {
  draw();
  expect(await screen.findByRole('option', { name: 'Approve order', hidden: true })).toBeInTheDocument();
  for (const name of ['Content', 'Appearance', 'Page action', 'Server action', 'Workflow', 'Sub-actions']) {
    expect(screen.getByRole('button', { name })).toBeInTheDocument();
  }
  expect(screen.getByRole('button', { name: 'Content' })).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('button', { name: 'Page action' })).toHaveAccessibleDescription('→ 235');
  expect(screen.getByRole('button', { name: 'Server action' })).toHaveAccessibleDescription('None');
});

it('a variant change writes the preset colours and the component variant, as the old panel did', () => {
  const onUpdateComponent = draw();
  open('Appearance');
  fireEvent.change(screen.getByLabelText('Variant'), { target: { value: 'primary' } });
  const [, , update] = onUpdateComponent.mock.lastCall!;
  expect(update.variant).toBe('primary');
  expect(update.properties.style).toMatchObject({
    variant: 'primary',
    textColor: 'var(--cs-on-accent, #fff)',
    backgroundColor: 'var(--cs-accent, var(--apb-primary, #2d72d2))'
  });
  expect(update.properties.navigateTo).toBe('235');
});

it('toggles keep their raw property semantics (flat inside style, the rest of style untouched)', () => {
  const onUpdateComponent = draw();
  open('Appearance');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Flat (no shadow)' }));
  expect(onUpdateComponent.mock.lastCall![2].properties.style).toEqual({ variant: 'ghost', flat: true, icon: 'Play' });
  open('Page action');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Reload the page queries' }));
  expect(onUpdateComponent.mock.lastCall![2].properties.refreshQueries).toBe(true);
});

it('choosing a workflow writes id, name and label of the main action', async () => {
  const onUpdateComponent = draw();
  open('Workflow');
  await screen.findByRole('option', { name: 'Approve order' });
  fireEvent.change(screen.getByLabelText('Choose a workflow'), { target: { value: '7' } });
  expect(onUpdateComponent.mock.lastCall![2].properties.mainAction).toMatchObject({
    workflowId: '7',
    workflowName: 'Approve order',
    workflowLabel: 'Approve order'
  });
});
