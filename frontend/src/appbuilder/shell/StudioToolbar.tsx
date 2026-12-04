import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ArrowLeft, Monitor, Smartphone } from 'lucide-react';
import type { Revision } from '../types';
import { RevisionMenu } from './RevisionMenu';
import { DebugConsoleButton } from './DebugConsoleButton';
import { EditToolbarActions, EditToolbarActionsProps } from './EditToolbarActions';

export type PreviewDevice = 'desktop' | 'mobile';

interface StudioToolbarProps extends EditToolbarActionsProps {
  pageTitle: string;
  previewTitle: string;
  statusPill: React.ReactNode;
  currentRevision: Revision | null;
  onSelectRevision: (revision: Revision) => void;
  previewDevice: PreviewDevice;
  setPreviewDevice: (device: PreviewDevice) => void;
}

/** The studio header: page title, revision and status on the left, mode-dependent actions on the right. */
export const StudioToolbar: React.FC<StudioToolbarProps> = (p) => {
  const { t, i18n } = useTranslation();
  const isPreview = p.mode === 'preview';
  const lastEdit = p.currentRevision
    ? t('editor.lastEdit', {
        defaultValue: 'Last edit: {{when}} by {{author}}',
        when: new Date(p.currentRevision.timestamp).toLocaleString(i18n.resolvedLanguage || i18n.language || 'en'),
        author: p.currentRevision.author
      })
    : '';

  return (
    <div className="app-builder-toolbar ab-toolbar" data-preview={isPreview ? 'true' : undefined}>
      <div className="ab-toolbar-left">
        <Link
          to="/appbuilder"
          className="ab-btn ab-btn-icon"
          title={t('builder.pagesTitle', { defaultValue: 'App Builder Pages' })}
          aria-label={t('builder.pagesTitle', { defaultValue: 'App Builder Pages' })}
        >
          <ArrowLeft size={14} />
        </Link>

        {isPreview ? (
          <>
            <span className="ab-toolbar-title">{p.previewTitle}</span>
            {p.statusPill}
          </>
        ) : (
          <>
            <span className="apb-toolbar-title ab-toolbar-title">{p.pageTitle}</span>
            <RevisionMenu currentRevision={p.currentRevision} onSelectRevision={p.onSelectRevision} />
            {p.statusPill}
            {p.currentRevision && (
              <span className="ab-toolbar-meta" title={lastEdit}>
                {lastEdit}
              </span>
            )}
          </>
        )}
      </div>

      <div className="ab-toolbar-right">
        {isPreview ? (
          <>
            <DebugConsoleButton
              active={p.consoleActive}
              errorCount={p.debugErrorCount}
              onToggle={p.onToggleConsole}
              title={t('editor.debugConsole', { defaultValue: 'Debug console' })}
            />

            <div className="ab-seg" role="group" aria-label={t('editor.previewDevice', { defaultValue: 'Preview viewport' })}>
              <button
                type="button"
                className="ab-seg-btn"
                data-active={p.previewDevice === 'desktop' || undefined}
                onClick={() => p.setPreviewDevice('desktop')}
                title={t('editor.previewDesktop', { defaultValue: 'Desktop preview' })}
              >
                <Monitor size={14} />
              </button>
              <button
                type="button"
                className="ab-seg-btn"
                data-active={p.previewDevice === 'mobile' || undefined}
                onClick={() => p.setPreviewDevice('mobile')}
                title={t('editor.previewMobile', { defaultValue: 'Mobile preview (390px)' })}
              >
                <Smartphone size={14} />
              </button>
            </div>

            {/* Only who may edit this page gets the switch (the server decides) */}
            {p.editSwitch}
          </>
        ) : (
          <EditToolbarActions {...p} />
        )}
      </div>
    </div>
  );
};
