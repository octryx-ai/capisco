import React from 'react';
import { useTranslation } from 'react-i18next';
import { Code, Columns, Eye, GitBranch, Pencil } from 'lucide-react';

/** The editor mode switch: Edit / Split / Preview / Code / Lineage. */
export const EditorModeSwitch: React.FC<{
  mode: string;
  setMode: (mode: any) => void;
  onEnterSplit: () => void;
  onOpenLineage: () => void;
}> = ({ mode, setMode, onEnterSplit, onOpenLineage }) => {
  const { t } = useTranslation();
  return (
    <div className="ab-seg" role="group" aria-label={t('editor.mode', { defaultValue: 'Editor mode' })}>
      <button
        type="button"
        className="ab-seg-btn"
        data-active={mode === 'edit' || undefined}
        onClick={() => setMode('edit')}
        title={t('common.edit', { defaultValue: 'Edit' })}
      >
        <Pencil size={13} />
        <span className="apb-btn-label">{t('common.edit', { defaultValue: 'Edit' })}</span>
      </button>
      <button
        type="button"
        className="ab-seg-btn"
        data-active={mode === 'split' || undefined}
        onClick={onEnterSplit}
        title={t('editor.tabSplit', { defaultValue: 'Split: Canvas + Live YAML/JSON' })}
      >
        <Columns size={13} />
        <span className="apb-btn-label">{t('editor.tabSplit', { defaultValue: 'Split' })}</span>
      </button>
      <button
        type="button"
        className="ab-seg-btn"
        data-active={mode === 'preview' || undefined}
        onClick={() => setMode('preview')}
        title={t('editor.tabPreview', { defaultValue: 'Preview (P)' })}
      >
        <Eye size={13} />
        <span className="apb-btn-label">{t('editor.tabPreview', { defaultValue: 'Preview' })}</span>
      </button>
      <button
        type="button"
        className="ab-seg-btn"
        data-active={mode === 'code' || undefined}
        onClick={() => setMode('code')}
        title={t('editor.tabCode', { defaultValue: 'Code (JSON / YAML)' })}
      >
        <Code size={13} />
        <span className="apb-btn-label">{t('editor.tabCode', { defaultValue: 'Code' })}</span>
      </button>
      <button
        type="button"
        className="ab-seg-btn"
        data-active={mode === 'lineage' || undefined}
        onClick={onOpenLineage}
        title={t('editor.tabLineage', { defaultValue: 'Data & Event Lineage Graph' })}
      >
        <GitBranch size={13} />
        <span className="apb-btn-label">{t('editor.tabLineage', { defaultValue: 'Lineage' })}</span>
      </button>
    </div>
  );
};
