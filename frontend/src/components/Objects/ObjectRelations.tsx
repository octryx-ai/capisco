import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { TypeIcon } from './TypeIcon';
import { ObjectValue } from './ObjectValue';
import { objectPath } from './objectLinks';
import type { RelatedObjects } from './objectTypes';

interface ObjectRelationsProps {
  relations: RelatedObjects[];
  workspace: string | null;
  onMore: (relation: RelatedObjects) => Promise<RelatedObjects>;
}

/** One compact table per relation: the related objects by title with their key properties and the total count. */
export const ObjectRelations: React.FC<ObjectRelationsProps> = ({ relations, workspace, onMore }) => {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState<Record<string, RelatedObjects>>({});
  if (!relations.length) return null;
  return (
    <div className="obj-relations">
      {relations.map(original => {
        const id = `${original.relation}:${original.direction}`;
        const relation = expanded[id] || original;
        return (
          <section key={id} className="obj-card obj-card--table" aria-label={relation.name}>
            <h2 className="obj-card__title">
              <TypeIcon icon={relation.type.icon} size={15} />
              {relation.name}
              <span className="obj-count">{relation.total}</span>
            </h2>
            {relation.unavailable && <p className="obj-muted">{t('objects.relationUnavailable', { defaultValue: 'Not available to you.' })}</p>}
            {!relation.unavailable && relation.items.length === 0 && <p className="obj-muted">{t('objects.relationEmpty', { defaultValue: 'None.' })}</p>}
            {relation.items.length > 0 && (
              <table className="obj-table">
                <thead>
                  <tr>
                    <th>{relation.type.name}</th>
                    {relation.columns.map(c => <th key={c.column} className={c.kind === 'AMOUNT' ? 'obj-num' : undefined}>{c.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {relation.items.map(item => (
                    <tr key={item.id}>
                      <td>
                        <Link to={objectPath(item.type, item.id, workspace, relation.type.page)}>{item.title || item.id}</Link>
                      </td>
                      {relation.columns.map(c => {
                        const value = (item.properties || []).find(p => p.column === c.column);
                        return (
                          <td key={c.column} className={c.kind === 'AMOUNT' ? 'obj-num' : undefined}>
                            <ObjectValue value={value?.value} kind={c.kind} concept={value?.concept} />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {relation.more && !expanded[id] && (
              <button type="button" className="btn-ghost btn-sm obj-more"
                onClick={() => onMore(original).then(next => setExpanded(current => ({ ...current, [id]: next }))).catch(() => undefined)}>
                {t('objects.showAll', { defaultValue: 'Show {{count}}', count: Math.min(relation.total, 100) })}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
};
