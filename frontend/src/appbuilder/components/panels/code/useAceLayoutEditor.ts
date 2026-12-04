import { MutableRefObject, useEffect, useRef, useState } from 'react';
import ace from 'ace-builds';
import 'ace-builds/src-noconflict/mode-json';
import 'ace-builds/src-noconflict/mode-yaml';
import 'ace-builds/src-noconflict/theme-github_dark';
import 'ace-builds/src-noconflict/theme-github_light_default';
import 'ace-builds/src-noconflict/ext-searchbox';
import { detectVizMode } from '../../../viz/theme';
import type { CodeFormat, ValidationResult } from './layoutCodeDocument';

interface AceLayoutEditorOptions {
  draft: string;
  format: CodeFormat;
  showDiff: boolean;
  validation: ValidationResult;
  focusEntityId: string | null;
  /** Called with the new text whenever the user edits inside Ace. */
  onUserEdit: (value: string) => void;
  /** Always points at the current apply handler (bound to Cmd/Ctrl+Enter). */
  applyRef: MutableRefObject<() => void>;
}

/**
 * Mounts the Ace editor for the Code panel and keeps mode, theme, value, annotations and focus line in sync.
 * The editor is unmounted while the diff view is shown.
 */
export const useAceLayoutEditor = ({
  draft,
  format,
  showDiff,
  validation,
  focusEntityId,
  onUserEdit,
  applyRef
}: AceLayoutEditorOptions) => {
  const [dark, setDark] = useState(() => detectVizMode() === 'dark');
  const editorHostRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<ace.Ace.Editor | null>(null);
  const suppressChangeRef = useRef(false);
  const onUserEditRef = useRef(onUserEdit);
  onUserEditRef.current = onUserEdit;

  // Sync dark mode from documentElement class
  useEffect(() => {
    const observer = new MutationObserver(() => setDark(detectVizMode() === 'dark'));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  // Mount Ace Editor once when not in Diff mode
  useEffect(() => {
    if (showDiff || !editorHostRef.current) return undefined;

    const editor = ace.edit(editorHostRef.current, {
      value: draft,
      mode: format === 'yaml' ? 'ace/mode/yaml' : 'ace/mode/json',
      theme: dark ? 'ace/theme/github_dark' : 'ace/theme/github_light_default',
      useWorker: false,
      showPrintMargin: false,
      tabSize: 2,
      useSoftTabs: true,
      wrap: false,
      foldStyle: 'markbegin',
      highlightActiveLine: true,
      fontSize: 12,
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    });
    editor.renderer.setScrollMargin(10, 16, 0, 0);
    editor.renderer.setPadding(10);

    editor.on('change', () => {
      if (suppressChangeRef.current) return;
      onUserEditRef.current(editor.getValue());
    });

    editor.commands.addCommand({
      name: 'applyToCanvas',
      bindKey: { win: 'Ctrl-Enter', mac: 'Command-Enter' },
      exec: () => applyRef.current()
    });

    editorRef.current = editor;
    return () => {
      editor.destroy();
      editorRef.current = null;
    };
  }, [showDiff]);

  // Keep Ace mode, theme, value, and gutter annotations synced
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.session.setMode(format === 'yaml' ? 'ace/mode/yaml' : 'ace/mode/json');
  }, [format]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.setTheme(dark ? 'ace/theme/github_dark' : 'ace/theme/github_light_default');
  }, [dark]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (editor.getValue() !== draft) {
      suppressChangeRef.current = true;
      const cursor = editor.getCursorPosition();
      editor.setValue(draft, -1);
      editor.moveCursorToPosition(cursor);
      suppressChangeRef.current = false;
    }
  }, [draft]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    if (!validation.ok) {
      editor.session.setAnnotations([
        {
          row: Math.max(0, (validation.line ?? 1) - 1),
          column: 0,
          text: validation.error || 'Syntax error',
          type: 'error'
        }
      ]);
    } else {
      editor.session.clearAnnotations();
    }
  }, [validation]);

  // Click-to-Line Sync: jump to selected widget/section ID inside Ace when in Split mode
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || !focusEntityId || showDiff) return;
    const text = editor.getValue();
    const lines = text.split('\n');
    const needleJson = `"id": "${focusEntityId}"`;
    const needleYaml = `id: ${focusEntityId}`;
    const needleYamlQuoted = `id: "${focusEntityId}"`;
    const rowIdx = lines.findIndex(
      (line) => line.includes(needleJson) || line.includes(needleYaml) || line.includes(needleYamlQuoted)
    );
    if (rowIdx >= 0) {
      editor.gotoLine(rowIdx + 1, 0, true);
      editor.scrollToLine(rowIdx + 1, true, true, () => {});
    }
  }, [focusEntityId, format, showDiff]);

  const foldSections = () => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.session.foldAll(1, editor.session.getLength(), 2);
  };

  const unfoldAll = () => {
    editorRef.current?.session.unfold();
  };

  const find = () => {
    editorRef.current?.execCommand('find');
  };

  return { editorHostRef, editorRef, foldSections, unfoldAll, find };
};
