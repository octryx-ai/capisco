import React from 'react';
import { useTranslation } from 'react-i18next';
import { facetRows } from './treeOrder';
import type { Facet } from './objectTypes';

interface FacetTreeProps {
  facet: Facet;
  selected: string | null;
  onSelect: (code: string | null) => void;
}

/** One taxonomy as a tree with the number of objects at or below each concept; a click narrows to it. */
export const FacetTree: React.FC<FacetTreeProps> = ({ facet, selected, onSelect }) => {
  const { t } = useTranslation();
  return (
    <section className="obj-facet" aria-label={facet.name}>
      <h3 className="obj-facet__title">
        {facet.name}
        {selected && (
          <button type="button" className="obj-facet__clear" onClick={() => onSelect(null)}>
            {t('objects.facetClear', { defaultValue: 'Clear' })}
          </button>
        )}
      </h3>
      <ul role="tree" aria-label={facet.name}>
        {facetRows(facet.nodes).map(({ node, depth }) => (
          <li key={node.code} role="treeitem" aria-selected={selected === node.code} aria-level={depth + 1}>
            <button type="button" className={`obj-facet__node${selected === node.code ? ' is-selected' : ''}`}
              style={{ paddingLeft: `${0.375 + depth * 0.875}rem` }} onClick={() => onSelect(selected === node.code ? null : node.code)}>
              <span className="obj-facet__label">{node.label}</span>
              <span className="obj-count">{node.total}</span>
            </button>
          </li>
        ))}
        {facet.unmapped > 0 && (
          <li className="obj-facet__unmapped obj-muted">
            {t('objects.facetUnmapped', { defaultValue: 'Unclassified' })} <span className="obj-count">{facet.unmapped}</span>
          </li>
        )}
      </ul>
    </section>
  );
};
