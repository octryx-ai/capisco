import React from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, Check, RotateCcw, Wand2, Download, AlertTriangle, CheckCircle2, Search, ChevronsDownUp, ChevronsUpDown, GitCompare } from 'lucide-react';
import type { CodeFormat, ValidationResult } from './layoutCodeDocument';

interface CodePanelToolbarProps {
  format: CodeFormat;
  validation: ValidationResult;
  dirty: boolean;
  showDiff: boolean;
  lineCount: number;
  containerCount: number;
  widgetCount: number;
  onSwitchFormat: (format: CodeFormat) => void;
  onToggleDiff: () => void;
  onFind: () => void;
  onFoldSections: () => void;
  onUnfoldAll: () => void;
  onFormat: () => void;
  onReset: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onApply: () => void;
}

/** Header of the Code panel: format switch, document stats, validation status and editor actions. */
export const CodePanelToolbar: React.FC<CodePanelToolbarProps> = ({
  format,
  validation,
  dirty,
  showDiff,
  lineCount,
  containerCount,
  widgetCount,
  onSwitchFormat,
  onToggleDiff,
  onFind,
  onFoldSections,
  onUnfoldAll,
  onFormat,
  onReset,
  onCopy,
  onDownload,
  onApply
}) => {
  const { t } = useTranslation();
  return (
    <div className="ab-code-head">
      <div className="ab-code-head-left">
        <div className="ab-seg" role="group" aria-label={t('editor.codeFormat', { defaultValue: 'Code format' })}>
          <button type="button" className="ab-seg-btn ab-seg-btn-xs" data-active={format === 'json' || undefined} onClick={() => onSwitchFormat('json')}>
            JSON
          </button>
          <button type="button" className="ab-seg-btn ab-seg-btn-xs" data-active={format === 'yaml' || undefined} onClick={() => onSwitchFormat('yaml')}>
            YAML
          </button>
        </div>

        <span className="ab-tree-pill">
          {lineCount} lines · {containerCount} sec · {widgetCount} widgets
        </span>

        {validation.ok ? (
          <span className="ab-json-status" data-ok="true">
            <CheckCircle2 size={12} />
            <span>{dirty ? t('editor.jsonValidModified', { defaultValue: 'Valid · Modified' }) : t('editor.jsonValid', { defaultValue: 'Valid' })}</span>
          </span>
        ) : (
          <span className="ab-json-status" data-ok="false" title={validation.error}>
            <AlertTriangle size={12} />
            <span>{t('editor.jsonInvalid', { defaultValue: 'Syntax error' })}</span>
          </span>
        )}
      </div>

      <div className="ab-code-head-right">
        {!showDiff && (
          <>
            <button
              type="button"
              onClick={onFind}
              className="ab-btn ab-btn-icon"
              title={t('studio.code.find', { defaultValue: 'Find & replace (⌘F)' })}
              aria-label={t('studio.code.find', { defaultValue: 'Find & replace (⌘F)' })}
            >
              <Search size={13} />
            </button>
            <button
              type="button"
              onClick={onFoldSections}
              className="ab-btn ab-btn-icon"
              title={t('studio.code.fold', { defaultValue: 'Fold sections' })}
              aria-label={t('studio.code.fold', { defaultValue: 'Fold sections' })}
            >
              <ChevronsDownUp size={13} />
            </button>
            <button
              type="button"
              onClick={onUnfoldAll}
              className="ab-btn ab-btn-icon"
              title={t('studio.code.unfold', { defaultValue: 'Unfold all' })}
              aria-label={t('studio.code.unfold', { defaultValue: 'Unfold all' })}
            >
              <ChevronsUpDown size={13} />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onToggleDiff}
          className="ab-btn"
          data-active={showDiff || undefined}
          disabled={!dirty && !showDiff}
          title={t('editor.diffAgainstCanvas', { defaultValue: 'Compare edits against canvas' })}
        >
          <GitCompare size={13} />
          <span>{t('editor.diff', { defaultValue: 'Diff' })}</span>
        </button>
        <button type="button" onClick={onFormat} className="ab-btn" disabled={!validation.ok} title={t('studio.code.format', { defaultValue: 'Format' })}>
          <Wand2 size={13} />
          <span>{t('editor.formatJson', { defaultValue: 'Format' })}</span>
        </button>
        <button type="button" onClick={onReset} className="ab-btn" disabled={!dirty} title={t('studio.code.reset', { defaultValue: 'Reset to canvas' })}>
          <RotateCcw size={13} />
        </button>
        <button
          type="button"
          onClick={onCopy}
          className="ab-btn ab-btn-icon"
          title={t('studio.code.copy', { defaultValue: 'Copy' })}
          aria-label={t('studio.code.copy', { defaultValue: 'Copy' })}
        >
          <Copy size={13} />
        </button>
        <button type="button" onClick={onDownload} className="ab-btn ab-btn-icon" title={`Download .${format}`}>
          <Download size={13} />
        </button>
        <button
          type="button"
          onClick={onApply}
          className="ab-btn ab-btn-primary"
          disabled={!dirty || !validation.ok}
          title={t('studio.code.applyHint', { defaultValue: 'Apply changes to the canvas (⌘Enter)' })}
        >
          <Check size={13} />
          <span>{t('editor.applyToCanvas', { defaultValue: 'Apply to Canvas' })}</span>
        </button>
      </div>
    </div>
  );
};
