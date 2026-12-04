import React, { useMemo } from 'react';
import i18next from 'i18next';
import { ComponentRenderProps } from '../registry';
import { resolveAll, resolveI18n } from '../../utils/textResolve';
import { usePageQuery } from '../../hooks/usePageData';

/**
 * Breadcrumb bar from a JSON list: [{"label","pageId","params"}]. Entries with a pageId are linked to
 * /appbuilder/<pageId>/view?
 */

interface CrumbDef {
  label: string;
  pageId?: string;
  params?: Record<string, any>;
}

const parseItems = (raw: any): CrumbDef[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item: any) => item && (item.label !== undefined || item.pageId !== undefined))
      .map((item: any) => ({
        label: String(item.label ?? ''),
        pageId: item.pageId !== undefined && item.pageId !== null && String(item.pageId) !== ''
          ? String(item.pageId)
          : undefined,
        params: item.params && typeof item.params === 'object' ? item.params : undefined
      }));
  } catch {
    return [];
  }
};

const asNumber = (value: any, fallback: number): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

const SAMPLE_ITEMS: CrumbDef[] = [
  { label: 'Start', pageId: '1' },
  { label: 'Overview', pageId: '2' },
  { label: 'Detail' }
];

export const BreadcrumbComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const t = i18next.t.bind(i18next) as any;
  const props = component.properties || {};

  const queryName = props.queryName ? String(props.queryName) : '';
  const query = usePageQuery(queryName || null);
  const row = query.exists ? query.row : null;

  const configured = useMemo(() => parseItems(props.items), [props.items]);
  const items = configured.length > 0 ? configured : editMode ? SAMPLE_ITEMS : [];

  const separator = props.separator !== undefined && props.separator !== '' ? String(props.separator) : '/';
  // Without an explicit setting, the theme's colours. A fixed hex value does not know about the dark
  // background: #16181d on #1f1f1f measures 1.08 contrast, and the last entry was simply invisible there.
  const linkColor = props.linkColor ? String(props.linkColor) : 'var(--apb-primary, #2f5ba8)';
  const activeColor = props.activeColor ? String(props.activeColor) : 'var(--apb-heading, #16181d)';
  const fontSize = asNumber(props.fontSize, 13);

  if (items.length === 0) {
    return (
      <div style={{ color: 'var(--apb-muted, #656c7a)', fontSize: '14px' }}>
        {editMode ? t('widget.breadcrumb.editHint', { defaultValue: 'Breadcrumb widget: maintain the path list in the properties' }) : ''}
      </div>
    );
  }

  const buildHref = (crumb: CrumbDef): string => {
    const qp = new URLSearchParams();
    const params = crumb.params || {};
    Object.keys(params).forEach(key => {
      const value = resolveAll(String(params[key] ?? ''), row);
      if (value !== '') qp.append(key, value);
    });
    const search = qp.toString();
    return `/appbuilder/${crumb.pageId}/view${search ? '?' + search : ''}`;
  };

  return (
    <nav style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', fontSize: `${fontSize}px` }}>
      {items.map((crumb, index) => {
        const isLast = index === items.length - 1;
        const label = resolveAll(resolveI18n(crumb.label, t), row) || crumb.label;
        return (
          <React.Fragment key={`${index}-${crumb.label}`}>
            {index > 0 && <span style={{ color: 'var(--apb-muted, #656c7a)' }}>{separator}</span>}
            {!isLast && crumb.pageId ? (
              <a
                href={buildHref(crumb)}
                onClick={editMode ? (e) => e.preventDefault() : undefined}
                style={{ color: linkColor, textDecoration: 'none' }}
              >
                {label}
              </a>
            ) : (
              <span style={{ color: isLast ? activeColor : 'var(--apb-muted, #656c7a)', fontWeight: isLast ? 600 : 400 }}>
                {label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};
