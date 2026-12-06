import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { TypeIcon } from './TypeIcon';
import { ObjectValue } from './ObjectValue';
import { objectPath } from './objectLinks';
import type { SearchHit } from './objectTypes';

/** Search hits as a dense table: title with type icon, type, and the few properties that tell them apart. */
export const ObjectResultsTable: React.FC<{ hits: SearchHit[]; workspace: string | null }> = ({ hits, workspace }) => {
  const { t } = useTranslation();
  return (
    <table className="obj-table obj-results">
      <thead>
        <tr>
          <th>{t('objects.column.title', { defaultValue: 'Object' })}</th>
          <th>{t('objects.column.type', { defaultValue: 'Type' })}</th>
          <th>{t('objects.column.details', { defaultValue: 'Details' })}</th>
        </tr>
      </thead>
      <tbody>
        {hits.map(hit => (
          <tr key={`${hit.type.key}:${hit.id}`}>
            <td>
              <Link className="obj-hit" to={objectPath(hit.type.key, hit.id, workspace, hit.type.page)}>
                <TypeIcon icon={hit.type.icon} size={15} />
                <span>{hit.title || hit.id}</span>
              </Link>
            </td>
            <td className="obj-muted">{hit.type.name}</td>
            <td>
              <span className="obj-details">
                {(hit.properties || []).map(p => (
                  <span key={p.column} title={p.label}>
                    <ObjectValue value={p.value} kind={p.kind} concept={p.concept} />
                  </span>
                ))}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};
