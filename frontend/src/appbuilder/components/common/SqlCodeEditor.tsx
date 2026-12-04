import React, { useEffect, useRef, useState } from 'react';
import ace from 'ace-builds';
import 'ace-builds/src-noconflict/mode-sql';
import 'ace-builds/src-noconflict/theme-github_dark';
import 'ace-builds/src-noconflict/theme-github_light_default';
import 'ace-builds/src-noconflict/ext-searchbox';
import { detectVizMode } from '../../viz/theme';

interface SqlCodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  onRun?: () => void;
  placeholder?: string;
  minHeight?: number;
  ariaLabel?: string;
}

const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);

/*
 * SQL editor built on Ace:
 * - SQL syntax highlighting, line numbers, Cmd/Ctrl+F search, Cmd/Ctrl+Enter run
 * - Automatic Light / Dark theme synchronization (github_light_default / github_dark)
 * - Clean textarea fallback under JSDOM so unit tests can interact directly
 */
export const SqlCodeEditor: React.FC<SqlCodeEditorProps> = ({
  value,
  onChange,
  onRun,
  placeholder = 'SELECT * FROM ...',
  minHeight = 140,
  ariaLabel = 'SQL query'
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<ace.Ace.Editor | null>(null);
  const suppressRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRun);
  onChangeRef.current = onChange;
  onRunRef.current = onRun;

  const [dark, setDark] = useState(() => detectVizMode() === 'dark');

  useEffect(() => {
    const observer = new MutationObserver(() => setDark(detectVizMode() === 'dark'));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (isJsdom || !hostRef.current) return undefined;
    const editor = ace.edit(hostRef.current, {
      value: value || '',
      mode: 'ace/mode/sql',
      theme: dark ? 'ace/theme/github_dark' : 'ace/theme/github_light_default',
      useWorker: false,
      showPrintMargin: false,
      tabSize: 2,
      useSoftTabs: true,
      wrap: true,
      highlightActiveLine: true,
      fontSize: 12,
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    });
    editor.renderer.setScrollMargin(6, 8, 0, 0);
    editor.renderer.setPadding(8);

    editor.on('change', () => {
      if (suppressRef.current) return;
      onChangeRef.current(editor.getValue());
    });

    editor.commands.addCommand({
      name: 'runSqlQuery',
      bindKey: { win: 'Ctrl-Enter', mac: 'Command-Enter' },
      exec: () => onRunRef.current?.()
    });

    editorRef.current = editor;
    return () => {
      editor.destroy();
      editorRef.current = null;
    };
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.setTheme(dark ? 'ace/theme/github_dark' : 'ace/theme/github_light_default');
  }, [dark]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const next = value || '';
    if (editor.getValue() !== next) {
      suppressRef.current = true;
      const pos = editor.getCursorPosition();
      editor.setValue(next, -1);
      editor.moveCursorToPosition(pos);
      suppressRef.current = false;
    }
  }, [value]);

  if (isJsdom) {
    return (
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        style={{
          width: '100%',
          minHeight,
          padding: '8px',
          border: '1px solid var(--apb-border)',
          borderRadius: 'var(--apb-radius-sm)',
          backgroundColor: 'var(--apb-surface-sunken)',
          color: 'var(--apb-heading)',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: '12px',
          resize: 'vertical',
          boxSizing: 'border-box'
        }}
      />
    );
  }

  return (
    <div className="ab-sql-editor-frame" style={{ minHeight }}>
      <div ref={hostRef} className="ab-ace-host" style={{ minHeight }} />
      {!value && (
        <div className="ab-sql-placeholder" aria-hidden="true">
          {placeholder}
        </div>
      )}
    </div>
  );
};

export default SqlCodeEditor;
