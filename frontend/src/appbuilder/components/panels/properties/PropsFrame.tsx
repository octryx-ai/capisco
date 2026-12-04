import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PropsSearchContext, PropsSearchField, usePropsSearch } from '../../props';

/**
 * The frame every properties view shares (widget, container, page settings):
 * a sticky top with the header and "Search settings", and a body of cards that
 * the search filters. While a search is active every card shows open.
 */
export const PropsFrame: React.FC<{ header: React.ReactNode; className?: string; children: React.ReactNode }> = ({ header, className, children }) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const bodyRef = useRef<HTMLDivElement>(null);
  const matches = usePropsSearch(bodyRef, query);
  return (
    <div className={['properties-panel apb-props', className].filter(Boolean).join(' ')}>
      <div className="apb-props__top">
        {header}
        <PropsSearchField value={query} onChange={setQuery} />
      </div>
      <PropsSearchContext.Provider value={query}>
        <div className="apb-props__body" ref={bodyRef}>
          {children}
          {matches === 0 && (
            <p className="apb-props-empty-search" role="status">
              {t('props.panel.noMatch', { defaultValue: 'No setting matches "{{query}}".', query: query.trim(), interpolation: { escapeValue: false } })}
            </p>
          )}
        </div>
      </PropsSearchContext.Provider>
    </div>
  );
};
