import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import { useAppBuilderStore } from '../../store';
import { showNotification } from '../../utils/notification';
import { CodeFormat, serializeDocument, validateDocument } from './code/layoutCodeDocument';
import { computeLineDiff } from './code/layoutLineDiff';
import { useAceLayoutEditor } from './code/useAceLayoutEditor';
import { CodePanelToolbar } from './code/CodePanelToolbar';

interface CodePanelProps {
  focusEntityId?: string | null;
  compact?: boolean;
}

/*
 * Studio code editor (Ace) with a lossless JSON <-> YAML switch; JSON stays the canonical backend format.
 * Offers live validation, a diff against the canvas, click-to-line sync in Split mode and Cmd+Enter Apply.
 */
export const CodePanel: React.FC<CodePanelProps> = ({ focusEntityId = null, compact = false }) => {
  const { t } = useTranslation();
  const buildLayoutJson = useAppBuilderStore(state => state.buildLayoutJson);
  const containers = useAppBuilderStore(state => state.containers);
  const settings = useAppBuilderStore(state => state.settings);
  const setContainers = useAppBuilderStore(state => state.setContainers);
  const setSettings = useAppBuilderStore(state => state.setSettings);
  const setLayoutDocument = useAppBuilderStore(state => state.setLayoutDocument);
  const setPageQueries = useAppBuilderStore((state: any) => state.setPageQueries);
  const setMode = useAppBuilderStore(state => state.setMode);

  const [format, setFormat] = useState<CodeFormat>(() => {
    try {
      return localStorage.getItem('capisco.codeStudio.format') === 'yaml' ? 'yaml' : 'json';
    } catch {
      return 'json';
    }
  });
  const [showDiff, setShowDiff] = useState(false);

  const canonicalObj = useMemo(() => {
    try {
      return JSON.parse(buildLayoutJson());
    } catch {
      return { settings, containers };
    }
  }, [buildLayoutJson, containers, settings]);

  const canonicalText = useMemo(() => serializeDocument(canonicalObj, format), [canonicalObj, format]);

  const [draft, setDraft] = useState<string>(canonicalText);
  const [draftBaseText, setDraftBaseText] = useState<string>(canonicalText);
  const [dirty, setDirty] = useState(false);

  // Keep clean draft & base snapshot in sync when canvas changes externally
  useEffect(() => {
    if (!dirty) {
      setDraft(canonicalText);
      setDraftBaseText(canonicalText);
    }
  }, [canonicalText, dirty]);

  const canvasDiverged = dirty && canonicalText !== draftBaseText;

  const validation = useMemo(() => validateDocument(draft, format), [draft, format]);
  const lineCount = useMemo(() => draft.split('\n').length, [draft]);
  const containerCount = validation.ok && Array.isArray(validation.parsed?.containers) ? validation.parsed.containers.length : containers.length;
  const widgetCount =
    validation.ok && Array.isArray(validation.parsed?.containers)
      ? validation.parsed.containers.reduce((sum: number, c: any) => sum + (Array.isArray(c?.components) ? c.components.length : 0), 0)
      : 0;

  const diffRows = useMemo(() => (showDiff ? computeLineDiff(canonicalText, draft) : []), [showDiff, canonicalText, draft]);

  const applyRef = useRef<() => void>(() => {});
  const { editorHostRef, editorRef, foldSections, unfoldAll, find } = useAceLayoutEditor({
    draft,
    format,
    showDiff,
    validation,
    focusEntityId,
    onUserEdit: value => {
      setDraft(value);
      setDirty(true);
    },
    applyRef
  });

  const handleApplyToCanvas = useCallback(() => {
    const currentText = editorRef.current ? editorRef.current.getValue() : draft;
    const check = validateDocument(currentText, format);
    if (!check.ok || !check.parsed) {
      showNotification(check.error || 'Invalid syntax', 'error');
      return;
    }
    const parsed = check.parsed;
    setLayoutDocument(parsed);
    if (Array.isArray(parsed.containers)) {
      setContainers(parsed.containers, { pushToHistory: true, syncSelection: true });
    }
    if (parsed.settings && typeof parsed.settings === 'object') {
      setSettings(parsed.settings);
    }
    if (Array.isArray(parsed.queries) && typeof setPageQueries === 'function') {
      setPageQueries(parsed.queries);
    }
    setDirty(false);
    setDraftBaseText(currentText);
    setShowDiff(false);
    showNotification(
      t('editor.jsonApplied', {
        defaultValue: '{{fmt}} layout applied to canvas (Undo available).',
        fmt: format.toUpperCase()
      }),
      'success'
    );
    if (!compact) {
      setMode('edit');
    }
  }, [draft, format, compact, setLayoutDocument, setContainers, setSettings, setPageQueries, setMode, t]);

  applyRef.current = handleApplyToCanvas;

  const handleSwitchFormat = (nextFormat: CodeFormat) => {
    if (nextFormat === format) return;
    if (dirty) {
      if (!validation.ok || !validation.parsed) {
        showNotification(
          t('editor.fixSyntaxBeforeSwitch', {
            defaultValue: 'Fix the syntax error before switching to {{fmt}}.',
            fmt: nextFormat.toUpperCase()
          }),
          'error'
        );
        return;
      }
      setDraft(serializeDocument(validation.parsed, nextFormat));
    } else {
      setDraft(serializeDocument(canonicalObj, nextFormat));
    }
    setFormat(nextFormat);
    try {
      localStorage.setItem('capisco.codeStudio.format', nextFormat);
    } catch {
      /* ignore */
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard
      .writeText(draft)
      .then(() => {
        showNotification(t('editor.codeCopied', { defaultValue: 'Code copied.' }), 'success');
      })
      .catch(() => {
        showNotification(t('editor.copyCodeFailed', { defaultValue: 'The code could not be copied.' }), 'error');
      });
  };

  const handleFormat = () => {
    if (!validation.ok || !validation.parsed) {
      showNotification(validation.error || 'Invalid syntax', 'error');
      return;
    }
    setDraft(serializeDocument(validation.parsed, format));
  };

  const handleReset = () => {
    setDraft(canonicalText);
    setDirty(false);
    setDraftBaseText(canonicalText);
    setShowDiff(false);
  };

  const handleDownload = () => {
    const ext = format === 'yaml' ? 'yaml' : 'json';
    const mime = format === 'yaml' ? 'text/yaml' : 'application/json';
    const blob = new Blob([draft], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(settings.title || 'page-layout').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={`ab-code-wrap ${compact ? 'ab-code-wrap-compact' : ''}`}>
      <div className="ab-code-card ab-json-studio">
        <CodePanelToolbar
          format={format}
          validation={validation}
          dirty={dirty}
          showDiff={showDiff}
          lineCount={lineCount}
          containerCount={containerCount}
          widgetCount={widgetCount}
          onSwitchFormat={handleSwitchFormat}
          onToggleDiff={() => setShowDiff(v => !v)}
          onFind={find}
          onFoldSections={foldSections}
          onUnfoldAll={unfoldAll}
          onFormat={handleFormat}
          onReset={handleReset}
          onCopy={handleCopyCode}
          onDownload={handleDownload}
          onApply={handleApplyToCanvas}
        />

        {!validation.ok && (
          <div className="ab-json-error-banner" role="alert">
            <AlertTriangle size={13} />
            <span>{validation.error}</span>
          </div>
        )}

        {canvasDiverged && (
          <div className="ab-json-error-banner" role="status">
            <AlertTriangle size={13} />
            <span>
              {t('studio.code.diverged', { defaultValue: 'The canvas changed while you edited the code. Compare the diff or reload before applying.' })}
            </span>
            <button type="button" className="ab-crumb-act" onClick={() => setShowDiff(true)}>
              {t('editor.diff', { defaultValue: 'Diff' })}
            </button>
            <button
              type="button"
              className="ab-crumb-act"
              onClick={() => {
                setDraft(canonicalText);
                setDraftBaseText(canonicalText);
                setDirty(false);
                setShowDiff(false);
              }}
            >
              {t('common.reset', { defaultValue: 'Reset' })}
            </button>
          </div>
        )}

        {showDiff ? (
          <div className="ab-json-diff-view">
            {diffRows.map((row, idx) => (
              <div key={idx} className="ab-diff-line" data-type={row.type}>
                <span className="ab-diff-num">{row.line}</span>
                <span className="ab-diff-sign">{row.type === 'added' ? '+' : row.type === 'removed' ? '-' : ' '}</span>
                <span className="ab-diff-text">{row.text}</span>
              </div>
            ))}
          </div>
        ) : (
          <div ref={editorHostRef} className="ab-ace-host" />
        )}

        <div className="ab-code-foot">
          <span>
            {format === 'yaml'
              ? t('editor.yamlCanonicalHint', { defaultValue: 'YAML view — automatically persisted as canonical JSON on Apply' })
              : t('editor.jsonCanonicalHint', { defaultValue: 'Canonical JSON layout — switch to YAML anytime for readable multi-line SQL' })}
          </span>
          <span>
            <kbd className="ab-kbd">⌘F</kbd> {t('studio.code.footFind', { defaultValue: 'Find' })} · <kbd className="ab-kbd">⌘↵</kbd>{' '}
            {t('studio.code.footApply', { defaultValue: 'Apply to canvas' })}
          </span>
        </div>
      </div>
    </div>
  );
};

export default CodePanel;
