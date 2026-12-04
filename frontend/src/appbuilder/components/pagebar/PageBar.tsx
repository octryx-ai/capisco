import React from 'react';
import { useTranslation } from 'react-i18next';
import { Code, Layers, Monitor, Plus, Redo2, Save, Settings, Smartphone, Stethoscope, Terminal, Undo2, Upload } from 'lucide-react';
import type { Revision } from '../../types';
import type { PageStatus } from './pageStatus';
import { VersionsMenu } from './VersionsMenu';
import './pageBar.css';

export type BuilderMode = 'edit' | 'preview' | 'code';

interface Props {
  mode: BuilderMode;
  canEdit: boolean;
  title: string;
  status: PageStatus;
  busy: boolean;
  onToggleEdit: () => void;
  undo: { can: boolean; run: () => void };
  redo: { can: boolean; run: () => void };
  onAddTile: () => void;
  palette: { open: boolean; toggle: () => void };
  pageSettings: { open: boolean; toggle: () => void };
  onToggleCode: () => void;
  onCheck?: () => void;
  debug: { open: boolean; errors: number; toggle: () => void };
  device: { value: 'desktop' | 'mobile'; set: (d: 'desktop' | 'mobile') => void };
  revisions: Revision[];
  currentRevisionId?: string | null;
  onRestore: (revision: Revision) => void;
  onSave: () => void;
  onPublish: () => void;
}

/** The status in plain words: what is unsaved, what is a draft, what readers see. */
export const useStatusText = () => {
  const { t } = useTranslation();
  return (status: PageStatus): { text: string; hint: string; tone: 'dirty' | 'draft' | 'live' | 'neutral' } => {
    const state =
      status.state === 'new'
        ? { text: t('pageBar.status.new', { defaultValue: 'New page - not saved yet' }), hint: '' }
        : status.state === 'never'
          ? {
              text: t('pageBar.status.never', { defaultValue: 'Draft {{draft}} - never published', draft: status.draft }),
              hint: t('pageBar.status.neverHint', { defaultValue: 'Only editors see this page so far.' })
            }
          : status.state === 'draftNewer'
            ? {
                text: t('pageBar.status.draftNewer', {
                  defaultValue: 'Draft {{draft}} saved - readers see version {{published}}',
                  draft: status.draft,
                  published: status.published
                }),
                hint: t('pageBar.status.draftNewerHint', { defaultValue: 'Publish to show the draft to everyone.' })
              }
            : status.state === 'published'
              ? {
                  text: t('pageBar.status.published', { defaultValue: 'Published - version {{published}}', published: status.published }),
                  hint: t('pageBar.status.publishedHint', { defaultValue: 'Everyone sees this state.' })
                }
              : { text: t('pageBar.status.unknown', { defaultValue: 'History not available' }), hint: '' };
    if (status.dirty) {
      return { text: t('pageBar.status.dirty', { defaultValue: 'Unsaved changes' }), hint: state.text, tone: 'dirty' };
    }
    return { ...state, tone: status.state === 'published' ? 'live' : status.state === 'unknown' || status.state === 'new' ? 'neutral' : 'draft' };
  };
};

/**
 * The bar above the page: view first, with an "Edit" switch for those who may edit (canEdit from the server).
 * Editing adds the tools (undo, add tile, settings, code, check, versions) and Save draft / Publish with the state in words.
 */
export const PageBar: React.FC<Props> = p => {
  const { t } = useTranslation();
  const statusText = useStatusText();
  // editing tools only for who may edit - whatever mode the store is in
  const editing = p.canEdit && p.mode !== 'preview';
  const status = statusText(p.status);
  return (
    <div
      className={`apb-pagebar app-builder-toolbar${editing ? ' apb-pagebar--edit' : ''}`}
      role="toolbar"
      aria-label={t('pageBar.label', { defaultValue: 'Page' })}
    >
      <div className="apb-pagebar__left">
        <span className="apb-pagebar__title" title={p.title}>
          {p.title}
        </span>
        {p.canEdit && (
          <span className={`apb-pagebar-status apb-pagebar-status--${status.tone}`} role="status" aria-live="polite" title={status.hint || undefined}>
            <span className="apb-pagebar-status__dot" aria-hidden="true" />
            <span className="apb-pagebar-status__text">{status.text}</span>
          </span>
        )}
      </div>

      <div className="apb-pagebar__right">
        {editing && (
          <>
            <div className="apb-pagebar-group">
              <button
                type="button"
                className="apb-pagebar-icon"
                onClick={p.undo.run}
                disabled={!p.undo.can}
                title={t('pageBar.undo', { defaultValue: 'Undo (Ctrl+Z)' })}
                aria-label={t('pageBar.undo', { defaultValue: 'Undo (Ctrl+Z)' })}
              >
                <Undo2 size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="apb-pagebar-icon"
                onClick={p.redo.run}
                disabled={!p.redo.can}
                title={t('pageBar.redo', { defaultValue: 'Redo (Ctrl+Y)' })}
                aria-label={t('pageBar.redo', { defaultValue: 'Redo (Ctrl+Y)' })}
              >
                <Redo2 size={16} aria-hidden="true" />
              </button>
            </div>
            <button type="button" className="apb-pagebar-btn apb-pagebar-btn--add" onClick={p.onAddTile} data-add-tile="toolbar">
              <Plus size={16} aria-hidden="true" />
              <span>{t('tiles.add.button', { defaultValue: 'Add tile' })}</span>
            </button>
            <button
              type="button"
              className="apb-pagebar-btn"
              aria-pressed={p.palette.open}
              onClick={p.palette.toggle}
              title={t('pageBar.moreBlocksHint', { defaultValue: 'All building blocks, for experts: drag them onto the page' })}
            >
              <Layers size={16} aria-hidden="true" />
              <span className="apb-btn-label">{t('pageBar.moreBlocks', { defaultValue: 'More blocks' })}</span>
            </button>
            <button
              type="button"
              className="apb-pagebar-btn"
              aria-pressed={p.pageSettings.open}
              onClick={p.pageSettings.toggle}
              title={t('editor.tabPageSettings', { defaultValue: 'Page settings' })}
            >
              <Settings size={16} aria-hidden="true" />
              <span className="apb-btn-label apb-btn-label--secondary">{t('editor.tabPageSettings', { defaultValue: 'Page settings' })}</span>
            </button>
            <button
              type="button"
              className="apb-pagebar-icon"
              aria-pressed={p.mode === 'code'}
              onClick={p.onToggleCode}
              title={t('editor.tabCode', { defaultValue: 'Code' })}
              aria-label={t('editor.tabCode', { defaultValue: 'Code' })}
            >
              <Code size={16} aria-hidden="true" />
            </button>
            {p.onCheck && (
              <button
                type="button"
                className="apb-pagebar-icon"
                onClick={p.onCheck}
                title={t('pageCheck.buttonTitle', { defaultValue: 'Run every query stored in this page and report which ones still work' })}
                aria-label={t('pageCheck.button', { defaultValue: 'Check page' })}
              >
                <Stethoscope size={16} aria-hidden="true" />
              </button>
            )}
          </>
        )}
        {!editing && (
          <div className="apb-pagebar-group" role="group" aria-label={t('pageBar.device', { defaultValue: 'Preview size' })}>
            <button
              type="button"
              className="apb-pagebar-icon"
              aria-pressed={p.device.value === 'desktop'}
              onClick={() => p.device.set('desktop')}
              title={t('editor.previewDesktop', { defaultValue: 'Desktop preview' })}
              aria-label={t('editor.previewDesktop', { defaultValue: 'Desktop preview' })}
            >
              <Monitor size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="apb-pagebar-icon"
              aria-pressed={p.device.value === 'mobile'}
              onClick={() => p.device.set('mobile')}
              title={t('editor.previewMobile', { defaultValue: 'Mobile preview (390px)' })}
              aria-label={t('editor.previewMobile', { defaultValue: 'Mobile preview (390px)' })}
            >
              <Smartphone size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        <button
          type="button"
          className="apb-pagebar-icon apb-pagebar-debug"
          aria-pressed={p.debug.open}
          onClick={p.debug.toggle}
          title={t('editor.debugConsoleFull', { defaultValue: 'Debug console (log, query metrics)' })}
          aria-label={t('editor.debugConsole', { defaultValue: 'Debug console' })}
        >
          <Terminal size={16} aria-hidden="true" />
          {p.debug.errors > 0 && <span className="apb-pagebar-badge">{p.debug.errors > 99 ? '99+' : p.debug.errors}</span>}
        </button>
        {p.canEdit && <VersionsMenu revisions={p.revisions} currentId={p.currentRevisionId} onRestore={p.onRestore} />}
        {p.canEdit && editing && (
          <>
            <button
              type="button"
              className="apb-pagebar-btn apb-pagebar-btn--primary"
              onClick={p.onSave}
              disabled={p.busy}
              title={t('pageBar.saveHint', { defaultValue: 'Keep a draft - readers do not see it yet (Ctrl+S)' })}
            >
              <Save size={16} aria-hidden="true" />
              <span>{t('pageBar.saveButton', { defaultValue: 'Save' })}</span>
            </button>
            <button
              type="button"
              className="apb-pagebar-btn apb-pagebar-btn--publish"
              onClick={p.onPublish}
              disabled={p.busy || !p.status.canPublish}
              title={
                p.status.canPublish
                  ? t('pageBar.publishHint', { defaultValue: 'Make it visible to everyone' })
                  : t('pageBar.nothingToPublish', { defaultValue: 'Nothing new to publish' })
              }
            >
              <Upload size={16} aria-hidden="true" />
              <span>{t('pageBar.publishButton', { defaultValue: 'Publish' })}</span>
            </button>
          </>
        )}
        {p.canEdit && (
          <button
            type="button"
            role="switch"
            aria-checked={editing}
            className="apb-pagebar-switch"
            onClick={p.onToggleEdit}
            title={
              editing
                ? t('pageBar.switchOffHint', { defaultValue: 'Back to the page as readers see it' })
                : t('pageBar.switchOnHint', { defaultValue: 'Change the page' })
            }
          >
            <span className="apb-pagebar-switch__track" aria-hidden="true">
              <span className="apb-pagebar-switch__thumb" />
            </span>
            <span>{t('pageBar.edit', { defaultValue: 'Edit' })}</span>
          </button>
        )}
      </div>
    </div>
  );
};
