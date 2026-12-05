import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Languages, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, Loading, Status } from '../../ui';
import HelpDocumentView from '../../../help/HelpDocumentView';
import type { HelpApi, HelpPreview, LanguageState } from '../../../help/api';
import type { TFunc } from '../../../utils/translateFunction';

export type Tone = 'ok' | 'warning' | 'idle';

/**
 * A language in one word: what readers get there and where it comes from. English is the written source; every
 * other language is translated from the published English page in the language management.
 */
export function languageWord(state: LanguageState | undefined, isSource: boolean, translating: boolean, t: TFunc): { tone: Tone; word: string } {
  if (isSource) {
    if (!state?.draft) return { tone: 'idle', word: t('bannerAdmin.missing', { defaultValue: 'missing' }) };
    if (state.published && !state.unpublishedChanges) return { tone: 'ok', word: t('helpAdmin.state.published', { defaultValue: 'Published' }) };
    return {
      tone: 'idle',
      word: state.published ? t('helpAdmin.state.changes', { defaultValue: 'Unpublished changes' }) : t('helpAdmin.state.draft', { defaultValue: 'Draft' })
    };
  }
  if (translating) return { tone: 'idle', word: t('helpAdmin.translations.translating', { defaultValue: 'Translating…' }) };
  const origin = state?.origin || 'missing';
  if (origin === 'missing') return { tone: 'idle', word: t('helpAdmin.translations.origin.missing', { defaultValue: 'Not translated' }) };
  if (state?.stale) return { tone: 'warning', word: t('helpAdmin.translations.sourceChanged', { defaultValue: 'Source changed' }) };
  if (origin === 'legacy') return { tone: 'idle', word: t('helpAdmin.translations.origin.legacy', { defaultValue: 'Written before' }) };
  const word =
    origin === 'manual'
      ? t('helpAdmin.translations.origin.manual', { defaultValue: 'Manual' })
      : origin === 'mixed'
        ? t('helpAdmin.translations.origin.mixed', { defaultValue: 'Machine and manual' })
        : t('helpAdmin.translations.origin.machine', { defaultValue: 'Machine translation' });
  return { tone: state?.texts?.missing ? 'idle' : 'ok', word };
}

/** The tab marker of a language: missing, outdated, or nothing. */
export function tabMarker(state: LanguageState | undefined): 'missing' | 'stale' | null {
  if (!state || state.origin === 'missing') return 'missing';
  return state.stale ? 'stale' : null;
}

/** Shows translated help sourced from language management. Manual edits are made there and survive machine translation. */
export default function HelpTranslationPanel({
  api,
  uuid,
  slug,
  code,
  name,
  state,
  englishUnpublished,
  translating,
  onTranslate,
  refreshKey
}: {
  api: HelpApi;
  uuid: string;
  slug: string;
  code: string;
  name: string;
  state?: LanguageState;
  englishUnpublished: boolean;
  translating: boolean;
  onTranslate: (force: boolean) => void;
  refreshKey: number;
}) {
  const { t } = useTranslation();
  const [preview, setPreview] = useState<HelpPreview | null | 'failed'>(null);

  useEffect(() => {
    let active = true;
    setPreview(null);
    api
      .previewHelpPage(uuid, code)
      .then(p => {
        if (active) setPreview(p);
      })
      .catch(() => {
        if (active) setPreview('failed');
      });
    return () => {
      active = false;
    };
  }, [api, uuid, code, refreshKey]);

  const texts = state?.texts;
  const published = state?.published || state?.origin === 'legacy';
  const word = languageWord(state, false, translating, t);
  const link = `/language-management?tab=translations&lang=${encodeURIComponent(code)}&q=${encodeURIComponent(`help.${slug}.`)}`;
  const hint = { fontSize: '12px', color: 'var(--apb-muted)', lineHeight: 1.5 } as const;

  return (
    <div style={{ padding: '16px 24px 24px' }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Status tone={word.tone}>{word.word}</Status>
          {texts && texts.total > 0 && (
            <span style={{ fontSize: '12px', color: 'var(--apb-muted)' }}>
              {t('helpAdmin.translations.counts', {
                defaultValue: '{{translated}} of {{total}} texts translated',
                translated: texts.translated,
                total: texts.total
              })}
              {texts.missing > 0 && <> · {t('helpAdmin.translations.missingCount', { defaultValue: '{{count}} missing', count: texts.missing })}</>}
              {texts.outdated + texts.manualOutdated > 0 && (
                <>
                  {' '}
                  ·{' '}
                  {t('helpAdmin.translations.changedCount', { defaultValue: '{{count}} with a changed source', count: texts.outdated + texts.manualOutdated })}
                </>
              )}
              {texts.manual > 0 && <> · {t('helpAdmin.translations.manualCount', { defaultValue: '{{count}} written by hand', count: texts.manual })}</>}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Link className="btn-link" to={link}>
            {t('helpAdmin.translations.openTexts', { defaultValue: 'Edit texts in the language management' })}
          </Link>
          <Button onClick={() => onTranslate(false)} disabled={translating}>
            <RefreshCw size={14} className="mr-2" aria-hidden="true" />
            {t('helpAdmin.translations.translate', { defaultValue: 'Translate from English' })}
          </Button>
        </div>
      </div>

      <p style={{ ...hint, marginTop: 'var(--apb-space-tight)' }}>
        {t('helpAdmin.translations.explain', {
          defaultValue:
            'Help is written in English. {{language}} is translated from the published English page; a text corrected in the language management is never overwritten. Texts not translated yet appear in English.',
          language: name
        })}
      </p>
      {englishUnpublished && (
        <p style={hint}>
          {t('helpAdmin.translations.unpublishedEnglish', {
            defaultValue: 'The English draft has unpublished changes - the translation follows when you publish.'
          })}
        </p>
      )}
      {state?.origin === 'legacy' && (
        <p style={hint}>
          {t('helpAdmin.translations.legacy', {
            defaultValue: 'Readers still get a page written in this language before. Once texts are translated, they get the translation instead.'
          })}
        </p>
      )}
      {!published && !englishUnpublished && (texts?.total ?? 0) === 0 && (
        <p style={hint}>{t('helpAdmin.translations.publishFirst', { defaultValue: 'Publish the English page first - its texts are then translated.' })}</p>
      )}

      <div
        className="apb-help-preview"
        aria-label={t('helpAdmin.translations.previewLabel', { defaultValue: 'As readers will get it' })}
        style={{ marginTop: 'var(--apb-space-group)', paddingTop: 'var(--apb-space-group)', borderTop: '1px solid var(--apb-border)', maxWidth: '44rem' }}
      >
        {preview === null ? (
          <Loading inline />
        ) : preview === 'failed' ? (
          <p style={hint}>{t('helpAdmin.translations.previewFailed', { defaultValue: 'The preview could not be loaded.' })}</p>
        ) : (
          <>
            {preview.translated < preview.total && (
              <p className="flex items-center gap-2" style={{ ...hint, marginBottom: 'var(--apb-space-tight)' }}>
                <Languages className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
                {t('helpAdmin.translations.partly', {
                  defaultValue: '{{translated}} of {{total}} texts in {{language}}, the rest in English',
                  translated: preview.translated,
                  total: preview.total,
                  language: name
                })}
              </p>
            )}
            <HelpDocumentView title={preview.title} html={preview.html || ''} />
          </>
        )}
      </div>
    </div>
  );
}
