import { useEffect, useId, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, HelpCircle, Pencil, Search } from 'lucide-react';
import { EmptyState, Loading, Panel } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useHelpApi, uiLanguage, type HelpDocument, type HelpHit } from './api';
import { useContentLanguages, languageName } from './useContentLanguages';
import HelpDocumentView from './HelpDocumentView';

/**
 * Where "back" goes: the page the reader came from (?from=, set by the panel),
 * an address inside the application only - never another site, never help again.
 */
export const safeReturnPath = (from: string | null | undefined): string | null => {
  if (!from || !from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return null;
  if (/^\/help(\/|\?|#|$)/.test(from)) return null;
  return from.length > 2000 ? null : from;
};

/**
 * A help page on its own, at reading width; /help without a slug shows the general help. Readers see it in HelpShell,
 * administrators inside the platform with an "Edit" link, and the server decides what is shown (published pages the
 * reader may see).
 */
export default function HelpReaderPage() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const auth = useAuth() as any;
  const isAdmin = Boolean(auth?.hasRole?.('ADMIN'));
  const back = safeReturnPath(params.get('from'));
  const keep = back ? `?from=${encodeURIComponent(back)}` : '';
  const { t, i18n } = useTranslation();
  const lang = uiLanguage(i18n.language);
  const api = useHelpApi();
  const navigate = useNavigate();
  const { languages } = useContentLanguages();
  const [doc, setDoc] = useState<HelpDocument | null | undefined>(undefined);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<HelpHit[] | null>(null);
  const searchId = useId();

  useEffect(() => {
    let active = true;
    setDoc(undefined);
    (slug ? api.helpPage(slug, lang) : api.resolveHelp({ lang }))
      .then(d => {
        if (active) setDoc(d || null);
      })
      .catch(() => {
        if (active) setDoc(null);
      });
    return () => {
      active = false;
    };
  }, [api, slug, lang]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits(null);
      return;
    }
    let active = true;
    const timer = setTimeout(
      () =>
        api
          .searchHelp(q, lang)
          .then(l => {
            if (active) setHits(l);
          })
          .catch(() => {
            if (active) setHits([]);
          }),
      250
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [api, query, lang]);

  const open = (s: string) => {
    setQuery('');
    navigate(`/help/${s}${keep}`);
  };

  return (
    <div className="mx-auto" style={{ maxWidth: '760px' }}>
      {(back || (isAdmin && doc)) && (
        <div className="flex items-center gap-3" style={{ marginBottom: 'var(--apb-space-group)' }}>
          {back && (
            <Link to={back} className="btn-link gap-1" data-testid="help-back">
              <ArrowLeft size={14} aria-hidden="true" />
              {t('help.back', { defaultValue: 'Back' })}
            </Link>
          )}
          {isAdmin && doc && (
            <Link
              to={`/system/help/${encodeURIComponent(doc.uuid)}`}
              className="btn-secondary gap-2 ml-auto"
              data-testid="help-edit"
              style={{ padding: '6px 12px' }}
            >
              <Pencil size={14} aria-hidden="true" />
              {t('help.editPage', { defaultValue: 'Edit' })}
            </Link>
          )}
        </div>
      )}
      <div className="relative" style={{ marginBottom: 'var(--apb-space-section)' }}>
        <label htmlFor={searchId} className="sr-only">
          {t('help.search', { defaultValue: 'Search help' })}
        </label>
        <Search size={14} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--apb-muted)' }} />
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Escape') setQuery('');
          }}
          placeholder={t('help.search', { defaultValue: 'Search help' })}
          className="input w-full"
          style={{ paddingLeft: '32px' }}
          autoComplete="off"
        />
      </div>
      <Panel style={{ padding: 'var(--apb-space-section) calc(var(--apb-space-section) * 1.5)' }}>
        {hits ? (
          hits.length ? (
            <ul aria-label={t('help.results', { defaultValue: 'Search results' })} className="space-y-1">
              {hits.map(hit => (
                <li key={hit.uuid}>
                  <button
                    type="button"
                    onClick={() => open(hit.slug)}
                    className="w-full text-left rounded-md px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 focus:outline-none focus:ring-2
                      focus:ring-blue-500"
                  >
                    <span className="block" style={{ fontWeight: 600, color: 'var(--apb-heading)' }}>
                      {hit.title}
                    </span>
                    {hit.snippet && (
                      <span className="block line-clamp-2" style={{ fontSize: 'var(--apb-text-label)', color: 'var(--apb-muted)' }}>
                        {hit.snippet}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Search} title={t('help.noResults', { defaultValue: 'Nothing found' })} description={null} />
          )
        ) : doc === undefined ? (
          <Loading label={null} />
        ) : doc ? (
          <HelpDocumentView
            level="h1"
            title={doc.title}
            html={doc.html}
            onOpenHelp={open}
            fallbackLanguage={doc.fallback ? languageName(languages, lang) : null}
          />
        ) : (
          <EmptyState
            icon={HelpCircle}
            title={t('help.notFound', { defaultValue: 'This help page does not exist' })}
            description={t('help.searchInstead', { defaultValue: 'Search above to find other help pages.' })}
          />
        )}
      </Panel>
    </div>
  );
}
