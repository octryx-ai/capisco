import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentRenderProps } from '../registry';
import { useAppBuilderStore } from '../../store';
import { resolveI18n } from '../../utils/textResolve';

/** Heading level 1-6 from "h2" or 2. */
export const headingLevelOf = (level: unknown): number => {
  const n = Number(
    String(level ?? 'h2')
      .toLowerCase()
      .replace(/^h/, '')
  );
  return Number.isInteger(n) && n >= 1 && n <= 6 ? n : 2;
};

/** The page's headings in reading order, down to `depth`. */
export const TocComponent: React.FC<ComponentRenderProps> = ({ component }) => {
  const { t } = useTranslation();
  const containers = useAppBuilderStore(s => s.containers);
  const depth = Math.min(3, Math.max(1, Number(component.properties?.depth) || 2));
  const entries = useMemo(
    () =>
      containers.flatMap(c =>
        (c.components || [])
          .filter(x => x.type === 'heading' && headingLevelOf(x.properties?.level) <= depth && (x as any).print?.toc !== false)
          .map(x => ({ id: x.id, level: headingLevelOf(x.properties?.level), text: resolveI18n(x.content || '', t) }))
      ),
    [containers, depth, t]
  );
  const title = resolveI18n(component.properties?.title || '', t) || t('report.toc.title', { defaultValue: 'Contents' });
  return (
    <nav aria-label={title} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <strong style={{ color: 'var(--apb-heading, #16181d)', fontSize: 16 }}>{title}</strong>
      {entries.length === 0 && (
        <span style={{ color: 'var(--apb-muted, #656c7a)', fontSize: 12 }}>
          {t('widget.tableOfContents.empty', { defaultValue: 'No headings on this page yet.' })}
        </span>
      )}
      {entries.map(entry => (
        <a
          key={entry.id}
          href={`#rp-${entry.id}`}
          style={{ paddingLeft: (entry.level - 1) * 14, color: 'inherit', fontWeight: entry.level === 1 ? 600 : 400, fontSize: 14 }}
        >
          {entry.text}
        </a>
      ))}
    </nav>
  );
};
