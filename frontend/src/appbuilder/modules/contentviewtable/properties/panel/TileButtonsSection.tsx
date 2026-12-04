import React from 'react';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ComponentPropertiesProps } from '../../../registry';
import { PropField, PropRow, PropSection, ToggleField } from '../../../../components/props';
import { tileButtonsSummary } from '../contentViewTableSummaries';

/**
 * Buttons in the tile header: reload, and a CSV download whose separator and
 * character set sit right next to it - the file usually ends up in an Excel
 * that, depending on its locale, expects a semicolon.
 */
export const TileButtonsSection: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent }) => {
  const { t } = useTranslation();
  const p = component.properties || {};
  const set = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  return (
    <PropSection id="cvt.toolbar" icon={<Download />} title={t('props.contentViewTable.sectionTileButtons', { defaultValue: 'Tile buttons' })}
      summary={tileButtonsSummary(p, t as any)}>
      <ToggleField label={t('editor.refreshable', { defaultValue: 'Show a refresh button on this tile' })}
        checked={!!p.refreshable} onChange={checked => set('refreshable', checked)} />
      <ToggleField label={t('editor.exportable', { defaultValue: 'Show a download button on this tile (CSV)' })}
        checked={!!p.exportable} onChange={checked => set('exportable', checked)} />
      {p.exportable && (
        <PropRow>
          <PropField label={t('editor.exportSeparator', { defaultValue: 'Separator' })}>
            <input type="text" className="apb-prop-mono" value={p.exportSeparator ?? ';'} onChange={event => set('exportSeparator', event.target.value)} />
          </PropField>
          <PropField label={t('editor.exportCharset', { defaultValue: 'Character set' })}>
            <select value={p.exportCharset ?? 'UTF-8'} onChange={event => set('exportCharset', event.target.value)}>
              <option value="UTF-8">UTF-8</option>
              <option value="UTF-8-BOM">{t('props.contentViewTable.utfBomForExcel', { defaultValue: 'UTF-8 (BOM, for Excel)' })}</option>
              <option value="ISO-8859-1">ISO-8859-1</option>
              <option value="windows-1252">windows-1252</option>
            </select>
          </PropField>
        </PropRow>
      )}
    </PropSection>
  );
};
