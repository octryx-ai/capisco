/**
 * The two administration screens: languages come from the languages table, and
 * nothing is stored without the default language.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const api = vi.hoisted(() => ({
  languages: vi.fn(),
  listBanners: vi.fn(),
  saveBanner: vi.fn(),
  targets: vi.fn(),
  resetDismissals: vi.fn(),
  deleteBanner: vi.fn(),
  getHelpPage: vi.fn(),
  updateHelpPage: vi.fn(),
  translationStatus: vi.fn(),
  publishHelpPage: vi.fn(),
  uploadAsset: vi.fn(),
  translateHelpPage: vi.fn(),
  translationJob: vi.fn(),
  previewHelpPage: vi.fn()
}));
const auth = vi.hoisted(() => ({ getBackendUrl: () => '', getApiHeaders: () => ({}) }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => auth }));
const confirm = vi.hoisted(() => vi.fn(() => Promise.resolve(true)));
vi.mock('../../../context/ConfirmContext', () => ({ useConfirm: () => confirm }));
vi.mock('../../../utils/apiCache', () => ({ cachedGet: vi.fn(() => Promise.resolve([{ roleName: 'USER' }, { roleName: 'ADMIN' }])) }));
vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../../../help/api', async orig => ({ ...(await orig<any>()), useHelpApi: () => api }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    i18n: { language: 'en' },
    t: (k: string, o?: any) => String(o?.defaultValue ?? k).replace(/\{\{(\w+)\}\}/g, (_: string, n: string) => String(o?.[n] ?? ''))
  })
}));
// The real editor is TipTap in a lazy chunk; here a plain field stands in for it.
vi.mock('../help/editor/RichTextEditor', () => ({
  default: ({ onChange, docKey }: any) => (
    <textarea aria-label={`body-${docKey}`} onChange={e => onChange({ json: { type: 'doc' }, html: `<p>${e.target.value}</p>` })} />
  )
}));

import BannersPage from '../banners/BannersPage';
import HelpPageEditor from '../help/HelpPageEditor';

// Three languages, the default not first in the answer: order and marking come from the data.
const LANGUAGES = [
  { code: 'es', name: 'Español', isDefault: false },
  { code: 'en', name: 'English', isDefault: true },
  { code: 'fr', name: 'Français', isDefault: false }
];

beforeEach(() => {
  Object.values(api).forEach(f => f.mockReset());
  api.languages.mockResolvedValue([...LANGUAGES].sort((a, b) => Number(b.isDefault) - Number(a.isDefault)));
  api.listBanners.mockResolvedValue([]);
  api.targets.mockResolvedValue({ applications: [{ id: 3, name: 'Sales' }], pages: [{ id: 9, name: 'Orders', applicationId: 3 }], menuItems: [] });
  api.saveBanner.mockResolvedValue({});
  api.translationStatus.mockResolvedValue({});
  api.translationJob.mockResolvedValue(null);
  api.previewHelpPage.mockResolvedValue({ language: 'es', title: 'TICKETS', html: '<p>HOLA</p>', translated: 1, total: 2 });
  api.translateHelpPage.mockResolvedValue({ language: 'es', state: 'done', total: 0, done: 0, failed: 0 });
});

describe('banner administration', () => {
  const openNew = async () => {
    render(
      <MemoryRouter>
        <BannersPage />
      </MemoryRouter>
    );
    fireEvent.click((await screen.findAllByRole('button', { name: 'New banner' }))[0]);
    return screen.findByRole('dialog');
  };

  it('offers one tab per active language, the default first and marked', async () => {
    const dialog = await openNew();
    const tabs = within(dialog).getAllByRole('tab');
    expect(tabs.map(t => t.textContent)).toEqual([
      expect.stringMatching(/^Englishdefault/),
      expect.stringMatching(/^Español/),
      expect.stringMatching(/^Français/)
    ]);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    // Nothing written yet: every language is marked as missing.
    expect(within(tabs[1]).getByText('missing')).toBeInTheDocument();
  });

  it('refuses to save without a title in the default language', async () => {
    const dialog = await openNew();
    fireEvent.click(within(dialog).getByRole('tab', { name: /Español/ }));
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Title/ }), { target: { value: 'Solo español' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('A title in the default language is required')).toBeInTheDocument();
    expect(api.saveBanner).not.toHaveBeenCalled();
    // It took the author to the tab that needs the text.
    expect(within(dialog).getByRole('tab', { name: /English/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('saves only the languages somebody wrote in', async () => {
    const dialog = await openNew();
    fireEvent.change(within(dialog).getByRole('textbox', { name: /Title/ }), { target: { value: 'Release tonight' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(api.saveBanner).toHaveBeenCalled());
    expect(api.saveBanner.mock.calls[0][0].texts).toEqual({ en: { title: 'Release tonight', message: '' } });
  });

  it('cannot make maintenance closable', async () => {
    const dialog = await openNew();
    fireEvent.click(within(dialog).getByRole('radio', { name: /Maintenance/ }));
    const box = within(dialog).getByRole('checkbox', { name: 'Maintenance cannot be closed' });
    expect(box).toBeDisabled();
    expect(box).not.toBeChecked();
  });
});

describe('help page editor', () => {
  const page = {
    uuid: 'p1',
    slug: 'tickets',
    isDefault: false,
    revision: 2,
    publishedRevision: null,
    assignments: [],
    contents: { en: { title: 'Tickets', draftJson: null, draftHtml: '' } }
  };
  const show = async () => {
    api.getHelpPage.mockResolvedValue(page);
    api.updateHelpPage.mockImplementation((p: any) => Promise.resolve({ ...page, ...p }));
    render(
      <MemoryRouter initialEntries={['/system/help/p1']}>
        <Routes>
          <Route path="/system/help/:uuid" element={<HelpPageEditor />} />
        </Routes>
      </MemoryRouter>
    );
    await screen.findByRole('tablist');
  };

  it('has a tab for every active language from the languages table', async () => {
    await show();
    expect(screen.getAllByRole('tab').map(t => t.textContent?.replace(/default|missing/g, ''))).toEqual(['English', 'Español', 'Français']);
    expect(await screen.findByLabelText('body-en')).toBeInTheDocument();
  });

  it('keeps the default-language title mandatory', async () => {
    await show();
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('A title in the default language is required')).toBeInTheDocument();
    expect(api.updateHelpPage).not.toHaveBeenCalled();
  });

  it('saves the JSON and the HTML of English, the only language that is written', async () => {
    api.getHelpPage.mockResolvedValue({ ...page, contents: { ...page.contents, es: { title: 'Tickets', draftJson: null, draftHtml: '<p>old</p>' } } });
    api.updateHelpPage.mockImplementation((p: any) => Promise.resolve({ ...page, ...p }));
    render(
      <MemoryRouter initialEntries={['/system/help/p1']}>
        <Routes>
          <Route path="/system/help/:uuid" element={<HelpPageEditor />} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.change(await screen.findByLabelText('body-en'), { target: { value: 'Hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(api.updateHelpPage).toHaveBeenCalled());
    const sent = api.updateHelpPage.mock.calls[0][0];
    expect(sent.contents.en).toEqual({ title: 'Tickets', draftJson: { type: 'doc' }, draftHtml: '<p>Hello</p>' });
    // Other languages are not written here and do not travel - the server keeps what it has.
    expect(Object.keys(sent.contents)).toEqual(['en']);
  });

  it('shows another language as its translation from English and translates on request', async () => {
    api.translationStatus.mockResolvedValue({
      en: {
        draft: true,
        published: true,
        stale: false,
        unpublishedChanges: false,
        origin: 'source',
        texts: { total: 2, translated: 2, machine: 0, manual: 0, missing: 0, outdated: 0, manualOutdated: 0 }
      },
      es: {
        draft: false,
        published: true,
        stale: true,
        unpublishedChanges: false,
        origin: 'machine',
        texts: { total: 2, translated: 1, machine: 1, manual: 0, missing: 1, outdated: 1, manualOutdated: 0 }
      }
    });
    await show();
    fireEvent.click(screen.getByRole('tab', { name: /Español/ }));
    // No editor for Spanish: the page as readers get it, the state of its texts, and the way to the texts.
    expect(screen.queryByLabelText('body-es')).toBeNull();
    expect(await screen.findByText('HOLA')).toBeInTheDocument();
    expect(api.previewHelpPage).toHaveBeenCalledWith('p1', 'es');
    expect(screen.getByText(/1 of 2 texts translated/)).toBeInTheDocument();
    expect(screen.getAllByText('Source changed').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Edit texts in the language management' })).toHaveAttribute(
      'href',
      '/language-management?tab=translations&lang=es&q=help.tickets.'
    );

    fireEvent.click(screen.getByRole('button', { name: /Translate from English/ }));
    await waitFor(() => expect(api.translateHelpPage).toHaveBeenCalledWith('p1', { languages: ['es'], force: false }));
  });
});
