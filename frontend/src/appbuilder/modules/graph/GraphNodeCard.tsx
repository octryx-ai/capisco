import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Copy, EyeOff, FileText, Focus, Folder, Search, User, X } from 'lucide-react';
import type { VizTheme } from '../../viz/theme';
import { GRAPH_FONT, accentColor } from './graphPresets';

/**
 * The card of a clicked node: what it is (title, type, country), its facts (nodeDetailFields, a value may be copied)
 * and what the user can do with it (nodeActions). It sits in a corner of the canvas and stays until it is closed,
 * another node is clicked or the background is.
 */
export interface NodeCardRow {
  label: string;
  value: string;
  copy?: boolean;
}
export interface NodeCardAction {
  key: string;
  label: string;
  icon?: string;
  onClick: () => void;
  /** A page link: drawn as a link to this address, not as a button. */
  href?: string;
  /** A workflow action brings its own button (GraphNodeWorkflowAction). */
  element?: React.ReactNode;
}

const ICONS: Record<string, React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>> = {
  user: User,
  person: User,
  search: Search,
  document: FileText,
  folder: Folder,
  isolate: Focus,
  hide: EyeOff,
  copy: Copy
};

export const GraphNodeCard: React.FC<{
  theme: VizTheme;
  title: string;
  sub?: string;
  badge?: React.ReactNode;
  rows: NodeCardRow[];
  actions: NodeCardAction[];
  corner: 'top-left' | 'bottom-left';
  onCopy: (value: string) => void;
  onClose: () => void;
}> = ({ theme, title, sub, badge, rows, actions, corner, onCopy, onClose }) => {
  const { t } = useTranslation();
  const links = actions.filter(a => a.href && !a.element);
  const tools = actions.filter(a => !a.href || a.element);
  const button: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    border: `1px solid ${theme.grid}`,
    background: theme.surface,
    color: theme.ink.primary,
    borderRadius: 'var(--apb-radius-sm)',
    padding: '3px 8px',
    fontSize: 12,
    cursor: 'pointer',
    fontFamily: GRAPH_FONT
  };
  return (
    <section
      className="apb-graph-node-card"
      role="dialog"
      aria-label={title}
      style={{
        position: 'absolute',
        left: 8,
        ...(corner === 'top-left' ? { top: 8 } : { bottom: 8 }),
        zIndex: 6,
        width: 320,
        maxWidth: 'calc(100% - 16px)',
        maxHeight: 'calc(100% - 16px)',
        overflowY: 'auto',
        background: theme.surface,
        color: theme.ink.primary,
        border: `1px solid ${theme.grid}`,
        borderRadius: 'var(--apb-radius-sm)',
        boxShadow: '0 6px 20px rgba(16,24,40,.14)',
        padding: '10px 12px',
        fontSize: 12,
        fontFamily: GRAPH_FONT
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <strong style={{ flex: 1, minWidth: 0, fontSize: 14, overflowWrap: 'anywhere' }}>{title}</strong>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('widget.graph.closeCard', { defaultValue: 'Close' })}
          style={{ border: 'none', background: 'transparent', color: theme.ink.secondary, cursor: 'pointer', padding: 2, lineHeight: 0 }}
        >
          <X size={14} aria-hidden />
        </button>
      </div>
      {(sub || badge) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', color: theme.ink.muted, fontSize: 11, marginTop: 2 }}>
          {sub && <span>{sub}</span>}
          {badge}
        </div>
      )}
      {rows.length > 0 && (
        <dl
          style={{
            margin: '8px 0 0',
            paddingTop: 6,
            borderTop: `1px solid ${theme.grid}`,
            display: 'grid',
            gridTemplateColumns: 'auto minmax(0, 1fr)',
            columnGap: 12,
            rowGap: 3
          }}
        >
          {rows.map((r, i) => (
            <React.Fragment key={i}>
              <dt style={{ color: theme.ink.secondary }}>{r.label}</dt>
              <dd
                style={{
                  margin: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 4,
                  fontVariantNumeric: 'tabular-nums',
                  minWidth: 0
                }}
              >
                <span style={{ overflowWrap: 'anywhere', textAlign: 'right' }}>{r.value}</span>
                {r.copy && (
                  <button
                    type="button"
                    onClick={() => onCopy(r.value)}
                    title={t('widget.graph.copyValue', { defaultValue: 'Copy' })}
                    aria-label={`${t('widget.graph.copyValue', { defaultValue: 'Copy' })}: ${r.label}`}
                    style={{ border: 'none', background: 'transparent', color: theme.ink.secondary, cursor: 'pointer', padding: 1, lineHeight: 0 }}
                  >
                    <Copy size={12} aria-hidden />
                  </button>
                )}
              </dd>
            </React.Fragment>
          ))}
        </dl>
      )}
      {links.length > 0 && (
        <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', rowGap: 4 }}>
          {links.map(a => (
            <li key={a.key}>
              <a
                href={a.href}
                onClick={event => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                  event.preventDefault();
                  a.onClick();
                }}
                className="apb-graph-node-link"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: accentColor(theme), fontSize: 12, textUnderlineOffset: 2 }}
                data-node-action={a.key}
              >
                {a.label}
                <ArrowUpRight size={12} aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      )}
      {tools.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10, alignItems: 'center' }}>
          {tools.map(a => {
            if (a.element) return <React.Fragment key={a.key}>{a.element}</React.Fragment>;
            const Icon = ICONS[String(a.icon || '').toLowerCase()] || ArrowUpRight;
            return (
              <button key={a.key} type="button" onClick={a.onClick} style={button} data-node-action={a.key}>
                <Icon size={12} aria-hidden />
                {a.label}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
