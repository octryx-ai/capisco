import React from 'react';
import { useTranslation } from 'react-i18next';
import { ListChecks } from 'lucide-react';
import { PROPERTY_KINDS } from './ontologyTypes';
import { useKindLabel } from './useKindLabel';
import type { ObjectProperty, PropertyKind, Taxonomy } from './ontologyTypes';

interface TypePropertiesTableProps {
  properties: ObjectProperty[];
  taxonomies: Taxonomy[];
  onChange: (column: string, patch: Partial<ObjectProperty>) => void;
  onReview?: (column: string) => void;
}

/** Label, kind, taxonomy and visibility per column; a classified column links to its value review. */
export const TypePropertiesTable: React.FC<TypePropertiesTableProps> = ({ properties, taxonomies, onChange, onReview }) => {
  const { t } = useTranslation();
  const kindLabel = useKindLabel();
  const usable = taxonomies.filter(x => x.status !== 'REJECTED' && x.key);
  return (
    <table className="ont-table">
      <thead>
        <tr>
          <th>{t('ontology.property.column', { defaultValue: 'Column' })}</th>
          <th>{t('ontology.property.label', { defaultValue: 'Label' })}</th>
          <th>{t('ontology.property.kind', { defaultValue: 'Kind' })}</th>
          <th>{t('ontology.property.taxonomy', { defaultValue: 'Taxonomy' })}</th>
          <th>{t('ontology.property.visible', { defaultValue: 'Visible' })}</th>
        </tr>
      </thead>
      <tbody>
        {properties.map(p => (
          <tr key={p.column}>
            <td>
              <code>{p.column}</code>
            </td>
            <td>
              <input aria-label={t('ontology.property.label', { defaultValue: 'Label' })} value={p.label}
                onChange={e => onChange(p.column, { label: e.target.value })} />
            </td>
            <td>
              <select aria-label={t('ontology.property.kind', { defaultValue: 'Kind' })} value={p.kind}
                onChange={e => onChange(p.column, { kind: e.target.value as PropertyKind })}>
                {PROPERTY_KINDS.map(kind => (
                  <option key={kind} value={kind}>
                    {kindLabel(kind)}
                  </option>
                ))}
              </select>
            </td>
            <td className="ont-table__taxonomy">
              <select aria-label={t('ontology.property.taxonomyFor', { defaultValue: 'Taxonomy of {{column}}', column: p.column })}
                value={p.taxonomy || ''} onChange={e => onChange(p.column, { taxonomy: e.target.value || null })}>
                <option value="">–</option>
                {usable.map(x => (
                  <option key={x.key as string} value={x.key as string}>
                    {x.name}
                  </option>
                ))}
              </select>
              {p.taxonomy && onReview && (
                <button type="button" className="ont-iconbutton" onClick={() => onReview(p.column)}
                  aria-label={t('ontology.property.reviewValues', { defaultValue: 'Values' })} title={t('ontology.property.reviewValues', { defaultValue: 'Values' })}>
                  <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </td>
            <td>
              <input type="checkbox" aria-label={t('ontology.property.visibleFor', { defaultValue: 'Show {{column}}', column: p.column })}
                checked={p.visible} onChange={e => onChange(p.column, { visible: e.target.checked })} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};
