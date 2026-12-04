import React, { useEffect, useState } from 'react';
import { ComponentPropertiesProps } from '../../registry';
import { parseRows, parseStyle, getColumnCount } from '../contentViewTablePresentation';
import { TableRow, TableStyle } from '../types';
import { RowsListModal } from './modals/RowsListModal';
import { RowConfigurationModal } from './modals/RowConfigurationModal';
import { TitleSection } from './panel/TitleSection';
import { RowsSection } from './panel/RowsSection';
import { DataSection } from './panel/DataSection';
import { AppearanceSection } from './panel/AppearanceSection';
import { HeaderSection } from './panel/HeaderSection';
import { ColumnLayoutSection } from './panel/ColumnLayoutSection';
import { TileButtonsSection } from './panel/TileButtonsSection';
import { useRecordFieldNames } from './useRecordFieldNames';
import './contentViewTableProperties.css';

/**
 * The content-view table (a label/value detail card) in cards: title, rows, data source, appearance, header
 * row, column layout, tile buttons. Rows are edited in a dialog.
 */
export const ContentViewTableProperties: React.FC<ComponentPropertiesProps> = props => {
  const { component, containerId, onUpdateComponent } = props;
  const [rows, setRows] = useState<TableRow[]>(() => parseRows(component.properties?.rows));
  const [style, setStyle] = useState<TableStyle>(() => parseStyle(component.properties?.style));
  const [editingRow, setEditingRow] = useState<string | null>(null);
  const [showRowsModal, setShowRowsModal] = useState(false);
  const availableVariables = useRecordFieldNames(component.properties?.listenTo || 'capiscoSelectedRow');

  useEffect(() => {
    setRows(parseRows(component.properties?.rows));
    setStyle(parseStyle(component.properties?.style));
  }, [component.properties?.rows, component.properties?.style]);

  const setProperty = (key: string, value: unknown) => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, [key]: value } });
  const updateRows = (next: TableRow[]) => {
    setRows(next);
    setProperty('rows', JSON.stringify(next));
  };
  const updateStyle = (next: TableStyle) => {
    setStyle(next);
    setProperty('style', JSON.stringify(next));
  };

  const addRow = () => {
    const row: TableRow = { id: `row-${Date.now()}`, label: 'New Field', variables: [], formatting: {} };
    updateRows([...rows, row]);
    setEditingRow(row.id);
  };
  const deleteRow = (rowId: string) => {
    updateRows(rows.filter(row => row.id !== rowId));
    if (editingRow === rowId) setEditingRow(null);
  };
  const moveRow = (rowId: string, direction: 'up' | 'down') => {
    const index = rows.findIndex(row => row.id === rowId);
    const target = direction === 'up' ? index - 1 : index + 1;
    if (index === -1 || target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target], next[index]];
    updateRows(next);
  };
  const editedRow = editingRow ? rows.find(row => row.id === editingRow) : undefined;

  return (
    <>
      <TitleSection style={style} onUpdateStyle={updateStyle} />
      <RowsSection
        rows={rows}
        style={style}
        onAddRow={addRow}
        onDeleteRow={deleteRow}
        onMoveRow={moveRow}
        onEditRow={setEditingRow}
        onOpenOverview={() => setShowRowsModal(true)}
      />
      <DataSection {...props} />
      <AppearanceSection
        style={style}
        onUpdateStyle={updateStyle}
        styleProfile={component.properties?.styleProfile}
        onStyleProfile={value => setProperty('styleProfile', value)}
      />
      <HeaderSection style={style} onUpdateStyle={updateStyle} />
      <ColumnLayoutSection style={style} onUpdateStyle={updateStyle} />
      <TileButtonsSection {...props} />

      {showRowsModal && (
        <RowsListModal
          rows={rows}
          onClose={() => setShowRowsModal(false)}
          onAddRow={() => {
            setShowRowsModal(false);
            addRow();
          }}
          onDeleteRow={deleteRow}
          onMoveRow={moveRow}
          onEditRow={rowId => {
            setEditingRow(rowId);
            setShowRowsModal(false);
          }}
        />
      )}
      {editedRow && (
        <RowConfigurationModal
          key={editedRow.id}
          row={editedRow}
          columnCount={getColumnCount(style.columns)}
          availableVariables={availableVariables}
          onClose={() => setEditingRow(null)}
          onUpdateRow={updates => updateRows(rows.map(row => (row.id === editedRow.id ? { ...row, ...updates } : row)))}
        />
      )}
    </>
  );
};
