import React from 'react';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ContainerComponent } from '../../types';
import { resolveI18n } from '../../utils/textResolve';
import { RecordIcon } from '../../modules/RecordIcon';
/** A display-only grouping of existing widgets. IDs/bindings/actions stay intact. */
export function DetailPanel({
  tiles,
  renderTile,
  style,
  title
}: {
  tiles: ContainerComponent[];
  renderTile: (tile: ContainerComponent) => React.ReactNode;
  style?: React.CSSProperties;
  title?: string;
}) {
  const { t } = useTranslation();
  const groups = new Map<string, ContainerComponent[]>();
  tiles.forEach(tile => {
    const title = String(tile.properties?.disclosureGroup || '');
    groups.set(title, [...(groups.get(title) || []), tile]);
  });
  if (!groups.size) return null;
  return (
    <section className="apb-detail-panel" style={style}>
      <h2>{resolveI18n(title || t('editor.details', { defaultValue: 'Details' }), t)}</h2>
      {[...groups].map(([title, members]) => (
        <details key={title}>
          <summary>
            <RecordIcon name={members[0].properties?.disclosureIcon || 'file'} size={16} />
            <span>{resolveI18n(members.find(tile => tile.properties?.disclosureTitle?.trim())?.properties?.disclosureTitle || title, t)}</span>
            <ChevronDown size={14} />
          </summary>
          <div>
            {members.map(tile => (
              <React.Fragment key={tile.id}>{renderTile({ ...tile, properties: { ...tile.properties, collapsible: false } })}</React.Fragment>
            ))}
          </div>
        </details>
      ))}
    </section>
  );
}
