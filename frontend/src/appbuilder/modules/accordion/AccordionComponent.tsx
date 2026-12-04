import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { ComponentRenderProps } from '../registry';
import { resolveAll, resolveAllHtml, resolveI18n } from '../../utils/textResolve';
import { sanitizeHtml } from '../../utils/safeHtml';
import { translate } from '../../utils/translate';

/**
 * Collapsible sections from a JSON list.
 * allowMultiple=false switches to single selection (opening one closes the
 * previous).
 */

interface SectionDef {
  id: string;
  title: string;
  content?: string;
}

const parseSections = (raw: any): SectionDef[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s: any) => s && (s.id || s.title || s.label))
      .map((s: any, index: number) => ({
        id: String(s.id ?? `sec${index + 1}`),
        title: String(s.title ?? s.label ?? s.id ?? translate('widget.accordion.sectionN', 'Section {{n}}', { n: index + 1 })),
        content: s.content !== undefined && s.content !== null ? String(s.content) : ''
      }));
  } catch {
    return [];
  }
};

const asBool = (value: any, fallback: boolean): boolean => {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  return String(value).toLowerCase() === 'true';
};

const parseDefaultOpen = (raw: any): string[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(String);
  const text = String(raw).trim();
  if (!text) return [];
  if (text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return text
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
};

const SAMPLE_SECTIONS: SectionDef[] = [
  { id: 'sec1', title: 'Section 1', content: 'Sample content 1' },
  { id: 'sec2', title: 'Section 2', content: 'Sample content 2' }
];

export const AccordionComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const props = component.properties || {};

  const configured = useMemo(() => parseSections(props.sections), [props.sections]);
  const sections = configured.length > 0 ? configured : editMode ? SAMPLE_SECTIONS : [];
  const allowMultiple = asBool(props.allowMultiple, true);
  const contentIsHtml = asBool(props.contentIsHtml, true);

  const defaultOpen = useMemo(() => parseDefaultOpen(props.defaultOpen), [props.defaultOpen]);
  const [openIds, setOpenIds] = useState<string[]>([]);

  // Take over the default as soon as the configuration changes
  useEffect(() => {
    const valid = defaultOpen.filter(id => sections.some(s => s.id === id));
    setOpenIds(allowMultiple ? valid : valid.slice(0, 1));
  }, [JSON.stringify(defaultOpen), JSON.stringify(sections.map(s => s.id)), allowMultiple]);

  const toggle = (section: SectionDef) => {
    const isOpen = openIds.includes(section.id);
    const next = isOpen ? openIds.filter(id => id !== section.id) : allowMultiple ? [...openIds, section.id] : [section.id];
    setOpenIds(next);
    if (editMode) return;
    document.dispatchEvent(
      new CustomEvent('appbuilder-accordion-toggled', {
        detail: {
          componentId: component.id,
          sectionId: section.id,
          open: !isOpen,
          openIds: next
        }
      })
    );
  };

  if (sections.length === 0) {
    return (
      <div style={{ color: 'var(--apb-muted, #656c7a)', fontSize: '14px' }}>
        {editMode ? t('widget.accordion.editHint', { defaultValue: 'Accordion widget: maintain the sections in the properties' }) : ''}
      </div>
    );
  }

  return (
    <div style={{ width: '100%', border: '1px solid var(--apb-border, #e8e9ec)', borderRadius: 'var(--apb-radius)', overflow: 'hidden' }}>
      {sections.map((section, index) => {
        const isOpen = openIds.includes(section.id);
        const body = resolveAll(resolveI18n(section.content, t));
        return (
          <div key={section.id} style={{ borderTop: index === 0 ? 'none' : '1px solid var(--apb-border, #e8e9ec)' }}>
            <button
              type="button"
              onClick={() => toggle(section)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 12px',
                border: 'none',
                backgroundColor: isOpen ? 'var(--cs-surface-raised, var(--apb-surface-sunken, #f9fafb))' : 'var(--apb-surface, #ffffff)',
                cursor: 'pointer',
                textAlign: 'left',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--apb-heading, #16181d)'
              }}
            >
              {isOpen ? (
                <ChevronDown size={14} color="currentColor" style={{ color: 'var(--apb-muted, #656c7a)' }} />
              ) : (
                <ChevronRight size={14} color="currentColor" style={{ color: 'var(--apb-muted, #656c7a)' }} />
              )}
              <span>{resolveI18n(section.title, t) || section.id}</span>
            </button>
            {isOpen && (
              <div
                style={{
                  padding: '8px 12px 12px 34px',
                  fontSize: '12px',
                  borderTop: '1px solid var(--apb-border, #e8e9ec)',
                  backgroundColor: 'var(--apb-surface, #ffffff)',
                  color: 'var(--apb-text, #4a5058)'
                }}
              >
                {contentIsHtml ? (
                  <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(resolveAllHtml(resolveI18n(section.content, t))) }} />
                ) : (
                  <div style={{ whiteSpace: 'pre-wrap' }}>{body}</div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
