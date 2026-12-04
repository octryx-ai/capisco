import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TEXT_ON_TONE } from '../../utils/surface';
import {
  BindingContext,
  evaluateBindingExpression,
  getBindingContextSnapshot,
  resolveBindingString
} from '../../utils/binding';

/**
 * Property-panel input with binding support: after "{{" it suggests live-context paths with a value preview, and a
 * value containing {{...}} shows its evaluated result or error below the field. JS expressions (ternaries, comparisons) work too.
 */

interface Suggestion {
  label: string;      // path segment to insert
  insert: string;     // the complete path after insertion
  preview: string;    // value preview
}

interface BindingInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  rows?: number;
  style?: React.CSSProperties;
  /** Wiring from a surrounding label (PropField passes these). */
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  'aria-label'?: string;
}

const previewOf = (v: any): string => {
  if (v === undefined) return 'undefined';
  if (v === null) return 'null';
  if (Array.isArray(v)) return `Array(${v.length})`;
  if (typeof v === 'object') return 'Objekt';
  const s = JSON.stringify(v);
  return s.length > 34 ? s.slice(0, 34) + '…' : s;
};

/** The vars root without the window fallback (which would yield hundreds of entries). */
const safeVars = (ctx: BindingContext): Record<string, any> => {
  const v = (window as any).appBuilderVars;
  return v && typeof v === 'object' ? v : {};
};

const rootObjects = (ctx: BindingContext): Record<string, any> => ({
  selection: ctx.selection,
  queries: ctx.queries,
  params: ctx.params,
  user: ctx.user,
  vars: safeVars(ctx)
});

/** Returns suggestions for the path prefix before the cursor. */
const buildSuggestions = (pathText: string, ctx: BindingContext): Suggestion[] => {
  const roots = rootObjects(ctx);
  const dotIdx = pathText.lastIndexOf('.');
  const basePath = dotIdx >= 0 ? pathText.slice(0, dotIdx) : '';
  const partial = (dotIdx >= 0 ? pathText.slice(dotIdx + 1) : pathText).toLowerCase();

  let candidates: Array<[string, any]>;
  if (!basePath) {
    candidates = Object.entries(roots);
  } else {
    const rootName = basePath.split(/[.[]/)[0];
    if (!(rootName in roots)) return [];
    const baseValue = evaluateBindingExpression(basePath, {
      ...ctx,
      vars: roots.vars
    }).value;
    if (baseValue === null || baseValue === undefined) return [];
    if (Array.isArray(baseValue)) {
      // Array: offer [0] (plus the first row's fields as [0].field)
      const first = baseValue[0];
      const out: Suggestion[] = [{
        label: '[0]',
        insert: `${basePath}[0]`,
        preview: previewOf(first)
      }];
      if (first && typeof first === 'object') {
        Object.keys(first).slice(0, 30).forEach(k => out.push({
          label: `[0].${k}`,
          insert: `${basePath}[0].${k}`,
          preview: previewOf(first[k])
        }));
      }
      return out.filter(s => s.label.toLowerCase().includes(partial));
    }
    if (typeof baseValue !== 'object') return [];
    candidates = Object.entries(baseValue);
  }

  return candidates
    .filter(([k]) => k.toLowerCase().startsWith(partial))
    .slice(0, 40)
    .map(([k, v]) => ({
      label: k,
      insert: basePath ? `${basePath}.${k}` : k,
      preview: previewOf(v)
    }));
};

export const BindingInput: React.FC<BindingInputProps> = ({
  value,
  onChange,
  placeholder,
  multiline,
  rows = 3,
  style,
  id,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  'aria-label': ariaLabel
}) => {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [exprStart, setExprStart] = useState(-1); // position where the path starts in the text
  const [focused, setFocused] = useState(false);
  const [evalState, setEvalState] = useState<{ text: string; error?: string } | null>(null);

  // Live-Evaluation (debounced)
  useEffect(() => {
    if (!value || !value.includes('{{')) { setEvalState(null); return; }
    const timer = setTimeout(() => {
      try {
        const ctx = getBindingContextSnapshot();
        const exprs = [...value.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)].map(m => m[1]);
        for (const expr of exprs) {
          const r = evaluateBindingExpression(expr, ctx);
          if (r.error) { setEvalState({ text: '', error: r.error }); return; }
        }
        const resolved = resolveBindingString(value, ctx);
        setEvalState({
          text: typeof resolved === 'object' ? JSON.stringify(resolved).slice(0, 160) : String(resolved).slice(0, 160)
        });
      } catch (e: any) {
        setEvalState({ text: '', error: e?.message || String(e) });
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [value]);

  const closeSuggestions = useCallback(() => {
    setSuggestions([]);
    setExprStart(-1);
    setActiveIdx(0);
  }, []);

  /** Checks whether the cursor sits inside an open {{...}} and builds suggestions. */
  const refreshSuggestions = useCallback((text: string, cursor: number) => {
    const before = text.slice(0, cursor);
    const open = before.lastIndexOf('{{');
    if (open < 0 || before.indexOf('}}', open) >= 0) { closeSuggestions(); return; }
    const inner = before.slice(open + 2);
    const match = inner.match(/([a-zA-Z_$][\w$]*(?:\.[\w$]*|\[\d*\]?)*)$/);
    const pathText = match ? match[1] : '';
    // Cursor right after "{{" (optionally spaces) -> offer the roots
    if (!match && inner.trim() !== '') { closeSuggestions(); return; }
    try {
      const ctx = getBindingContextSnapshot();
      const list = buildSuggestions(pathText, ctx);
      setSuggestions(list);
      setActiveIdx(0);
      setExprStart(cursor - pathText.length);
    } catch (e) {
      closeSuggestions();
    }
  }, [closeSuggestions]);

  const applySuggestion = useCallback((s: Suggestion) => {
    const el = inputRef.current;
    if (!el || exprStart < 0) return;
    const cursor = el.selectionStart ?? value.length;
    const next = value.slice(0, exprStart) + s.insert + value.slice(cursor);
    onChange(next);
    closeSuggestions();
    const newPos = exprStart + s.insert.length;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(newPos, newPos);
    });
  }, [value, exprStart, onChange, closeSuggestions]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (suggestions.length === 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx(i => (i + 1) % suggestions.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx(i => (i - 1 + suggestions.length) % suggestions.length); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); applySuggestion(suggestions[activeIdx]); }
    else if (e.key === 'Escape') { closeSuggestions(); }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    onChange(e.target.value);
    refreshSuggestions(e.target.value, e.target.selectionStart ?? e.target.value.length);
  };

  // The field look of the properties panel (tokens follow light/dark mode).
  const baseStyle: React.CSSProperties = {
    width: '100%',
    minHeight: 32,
    boxSizing: 'border-box',
    padding: '5px 10px',
    color: 'var(--apb-text)',
    background: 'var(--apb-surface)',
    border: '1px solid var(--apb-border-field)',
    borderRadius: 'var(--apb-radius)',
    fontSize: value.includes('{{') ? '12px' : '14px',
    fontFamily: value.includes('{{') ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : undefined,
    ...style
  };

  const hasBinding = Boolean(value && value.includes('{{'));

  const field = multiline ? (
    <textarea
      ref={inputRef as React.RefObject<HTMLTextAreaElement>}
      id={id}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      aria-label={ariaLabel}
      value={value}
      rows={rows}
      placeholder={placeholder}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onFocus={() => setFocused(true)}
      onBlur={() => { setFocused(false); setTimeout(closeSuggestions, 150); }}
      onClick={(e) => refreshSuggestions(value, (e.target as HTMLTextAreaElement).selectionStart ?? 0)}
      style={{ ...baseStyle, resize: 'vertical' }}
    />
  ) : (
    <input
      ref={inputRef as React.RefObject<HTMLInputElement>}
      id={id}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      aria-label={ariaLabel}
      type="text"
      value={value}
      placeholder={placeholder}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onFocus={() => setFocused(true)}
      onBlur={() => { setFocused(false); setTimeout(closeSuggestions, 150); }}
      onClick={(e) => refreshSuggestions(value, (e.target as HTMLInputElement).selectionStart ?? 0)}
      style={baseStyle}
    />
  );

  return (
    <div style={{ position: 'relative' }}>
      {field}

      {/* Autocomplete-Dropdown */}
      {focused && suggestions.length > 0 && (
        <div style={{
          color: 'var(--apb-text, #4a5058)', position: 'absolute', left: 0, right: 0, top: '100%', zIndex: 1000,
          backgroundColor: 'var(--apb-surface, #ffffff)', border: '1px solid var(--apb-border, #e8e9ec)', borderRadius: 'var(--apb-radius)',
          marginTop: '2px', maxHeight: '220px', overflowY: 'auto',
          boxShadow: '0 8px 20px rgba(15, 23, 42, 0.18)'
        }}>
          {suggestions.map((s, i) => (
            <div
              key={s.insert}
              onMouseDown={(e) => { e.preventDefault(); applySuggestion(s); }}
              onMouseEnter={() => setActiveIdx(i)}
              style={{
                display: 'flex', justifyContent: 'space-between', gap: '10px',
                padding: '5px 10px', fontSize: '12px', cursor: 'pointer',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                backgroundColor: i === activeIdx ? '#eef3fb' : 'var(--apb-surface, #ffffff)',
                color: i === activeIdx ? TEXT_ON_TONE : 'var(--apb-text, #4a5058)'
              }}
            >
              <span style={{ color: 'var(--apb-primary, #2f5ba8)', whiteSpace: 'nowrap' }}>{s.label}</span>
              <span style={{ color: 'var(--apb-muted, #656c7a)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {s.preview}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Live-Evaluation */}
      {hasBinding && evalState && (
        <div style={{
          marginTop: '4px', padding: '4px 8px', borderRadius: 'var(--apb-radius-sm)', fontSize: '11px',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          backgroundColor: evalState.error ? '#fdf3f3' : '#f1f7f3',
          border: `1px solid ${evalState.error ? '#fecaca' : '#bbf7d0'}`,
          color: evalState.error ? '#9d2525' : '#14532d',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'
        }}
          title={evalState.error || evalState.text}
        >
          {evalState.error
            ? t('widget.errorColon', { defaultValue: 'Error: ' }) + evalState.error
            : `= ${evalState.text === '' ? t('widget.emptyParen', { defaultValue: '(empty)' }) : evalState.text}`}
        </div>
      )}
      {hasBinding && !evalState && null}
    </div>
  );
};

export default BindingInput;
