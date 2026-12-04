import React from 'react';
import { useTranslation } from 'react-i18next';
import { resolveI18n } from '../../appbuilder/utils/textResolve';
import type { TocEntry } from '../pagination/paginate';

interface Props {
  entries: TocEntry[];
  /** Page number offset (a cover page counts). */
  offset: number;
  depth: number;
  title?: string;
}

/** Table of contents: the report's headings with the page they print on. */
export const TocView: React.FC<Props> = ({ entries, offset, depth, title }) => {
  const { t } = useTranslation();
  const heading = resolveI18n(title || '', t) || t('report.toc.title', { defaultValue: 'Contents' });
  const shown = entries.filter(e => e.level <= depth);
  return (
    <nav className="rp-toc" aria-label={heading}>
      <h2 className="rp-toc__title">{heading}</h2>
      {shown.map(entry => (
        <a key={entry.id} className={`rp-toc__entry rp-toc__entry--l${Math.min(3, entry.level)}`} href={`#rp-${entry.id}`}>
          <span>{entry.text}</span>
          <span className="rp-toc__leader" aria-hidden="true" />
          <span className="rp-toc__page">{entry.page + offset}</span>
        </a>
      ))}
    </nav>
  );
};
