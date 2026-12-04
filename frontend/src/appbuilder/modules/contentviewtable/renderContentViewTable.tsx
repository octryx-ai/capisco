import type { parseStyle } from './contentViewTablePresentation';
import type { TFunction } from 'i18next';
import type { ContainerComponent } from '../../types/component';
import { getContentViewRowStyles } from './getContentViewRowStyles';
import React from 'react';
import { buildColumnGrid, getColumnCount, resolveColumnGroups, readableTextColor } from './contentViewTablePresentation';
import { TableRow } from './types';
import { resolveI18n, substituteVars, substituteVarsInTitle } from '../../utils/textResolve';
import { DARK } from '../../utils/surface';
import { TitleIcon } from '../../components/common/TitleIcon';
import { Check, Copy, Download, HelpCircle, RefreshCw } from 'lucide-react';
import type { StyleRecord } from './ContentViewTableComponent';
import { copyToClipboard } from './copyCellValue';

interface RenderContentViewTableProps {
  style: ReturnType<typeof parseStyle>;
  rows: TableRow[];
  component: ContainerComponent;
  t: TFunction<"translation", undefined>;
  selectedData: any;
  reload: () => void;
  downloadAsFile: () => void;
  statusMessage: string;
  dark: boolean;
  renderIcon: (iconName: string | undefined) => JSX.Element;
  renderedValues: Record<string, React.ReactNode>;
  cellValueAsText: (row: TableRow) => string;
  setCopyStatus: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  copyStatus: Record<string, boolean>;
}

export function renderContentViewTable({
  style,
  rows,
  component,
  t,
  selectedData,
  reload,
  downloadAsFile,
  statusMessage,
  dark,
  renderIcon,
  renderedValues,
  cellValueAsText,
  setCopyStatus,
  copyStatus,
}: RenderContentViewTableProps) {
  // With exactly one column pair and no groups this produces exactly the same
  // table as before the extension (30%/70%, one <tr> per row).
  const columnCount = getColumnCount(style.columns);
  const gridRows = buildColumnGrid(rows, columnCount);
  const columnGroups = resolveColumnGroups(style.columnGroups, columnCount);
  const showFieldValueHeader = style.headerFormatMode !== 'hide' && style.showHeader !== false;
  // Split of one column pair: 30% suits short labels and can be raised per widget. Without a fixed split the browser
  // distributes by content and one long value squeezes the label.
  const labelPercentSet = typeof style.labelColumnPercent === 'number';
  const { getRowStyle   } = getContentViewRowStyles({
    style, labelPercentSet,
  });
  const labelPercent = Math.min(60, Math.max(20, style.labelColumnPercent ?? 30));
  const labelColumnWidth = `${labelPercent / columnCount}%`;
  const valueColumnWidth = `${(100 - labelPercent) / columnCount}%`;

  // Cell padding is configurable: detail widgets are often wanted noticeably
  // denser than the default. Without a setting everything stays as it was.
  const cellPad = style.cellPadding || '12px 16px';

  const columnDivider = (columnIndex: number): string | undefined =>
    columnIndex > 0 ? `1px solid ${style.borderColor}` : undefined;

  // Gaps in shorter columns: empty cells keep the grid look instead of
  // letting the row collapse.
  const getEmptyCellStyle = (rowIndex: number): StyleRecord => {
    const cellStyle: StyleRecord = {
      padding: cellPad,
      borderBottom: `1px solid ${style.borderColor}`,
      backgroundColor: rowIndex % 2 === 1 ? style.rowAlternateBackgroundColor : style.rowBackgroundColor,
      color: readableTextColor(rowIndex % 2 === 1
        ? style.rowAlternateBackgroundColor : style.rowBackgroundColor)
    };

    if (style.minRowHeight) {
      cellStyle.minHeight = style.minRowHeight;
      cellStyle.height = style.minRowHeight;
    }

    return cellStyle;
  };

  return (
    <div style={{ 
      width: style.width, 
      height: '100%', 
      display: 'flex',
      flexDirection: 'column'
    }}>
      <div style={{ 
        border: `1px solid ${style.borderColor}`,
        borderRadius: 'var(--apb-radius)',
        overflow: 'hidden',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        fontSize: style.fontSize // Apply global font size
      }}>
        {/* Header row even without a title as soon as it carries buttons, so an
            untitled tile can still be reloaded or downloaded. */}
        {((style.tableTitle && style.showTitle !== false)
          || component.properties?.refreshable || component.properties?.exportable) && (
          <div style={{ 
            padding: '12px 16px', 
            fontSize: style.fontSize,
            fontWeight: 500,
            color: style.headerTextColor || readableTextColor(style.headerBackgroundColor),
            backgroundColor: style.headerBackgroundColor,
            borderBottom: `1px solid ${style.borderColor}`,
            borderRadius: 'var(--apb-radius) var(--apb-radius) 0 0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexShrink: 0 // Prevent title from shrinking
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <TitleIcon
                name={style.titleIcon}
                color={style.titleIconColor || style.headerTextColor}
              />
              {substituteVarsInTitle(resolveI18n(style.tableTitle, t), selectedData)}
              {(component.properties?.refreshable || component.properties?.exportable) && (
                <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                  {component.properties?.refreshable && (
                    <button
                      type="button"
                      onClick={reload}
                      title={t('refresh', { defaultValue: 'Refresh' })}
                      style={{
                        color: 'var(--apb-text, #4a5058)', background: 'none', border: 'none', cursor: 'pointer',
                        opacity: 0.55, display: 'inline-flex', alignItems: 'center', padding: 0
                      }}
                    >
                      <RefreshCw size={14} />
                    </button>
                  )}
                  {component.properties?.exportable && (
                    <button
                      type="button"
                      onClick={downloadAsFile}
                      title={t('downloadCsv', { defaultValue: 'Download as CSV' })}
                      style={{
                        color: 'var(--apb-text, #4a5058)', background: 'none', border: 'none', cursor: 'pointer',
                        opacity: 0.55, display: 'inline-flex', alignItems: 'center', padding: 0
                      }}
                    >
                      <Download size={14} />
                    </button>
                  )}
                </span>
              )}
            </div>

          </div>
        )}
        {statusMessage && (
          <div
            style={{
              padding: '10px 16px',
              fontSize: '12px',
              // The box has a background of its own, so the text colour
              // belongs with it and must not be inherited from the surface
              // around it - in dark mode it would otherwise stand light on
              // light. Both follow the mode.
              color: dark ? DARK.textMuted : 'var(--apb-muted)',
              backgroundColor: dark ? DARK.raised : 'var(--apb-surface-sunken)',
              borderBottom: `1px solid ${style.borderColor}`
            }}
          >
            {statusMessage}
          </div>
        )}
        <div style={{ 
          flex: 1, 
          overflow: 'auto',
          minHeight: 0 // Important for flex scrolling
        }}>
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            tableLayout: labelPercentSet ? 'fixed' : undefined
          }}>
            {/* The column widths must live here, not on the header row:
                without a "Field | Value" header there is no header cell that
                could carry them - the split would then have no effect. */}
            {labelPercentSet && (
              <colgroup>
                {Array.from({ length: columnCount }).map((_, columnIndex) => (
                  <React.Fragment key={`col-${columnIndex}`}>
                    <col style={{ width: labelColumnWidth }} />
                    <col style={{ width: valueColumnWidth }} />
                  </React.Fragment>
                ))}
              </colgroup>
            )}
            {(columnGroups.length > 0 || showFieldValueHeader) && (
              <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                {/* Group headings span their column pairs */}
                {columnGroups.length > 0 && (
                  <tr style={{
                    backgroundColor: style.headerBackgroundColor,
                    color: style.headerTextColor || readableTextColor(style.headerBackgroundColor)
                  }}>
                    {columnGroups.map((group, groupIndex) => (
                      <th
                        key={`cvt-group-${groupIndex}`}
                        colSpan={group.span * 2}
                        style={{
                          padding: cellPad,
                          textAlign: 'center',
                          borderBottom: `1px solid ${style.borderColor}`,
                          borderLeft: columnDivider(groupIndex),
                          fontSize: style.fontSize,
                          fontWeight: 600,
                          backgroundColor: style.headerBackgroundColor,
                          // The colour goes on the cell, not only on the row:
                          // a CSS rule on th beats inheritance, and then the
                          // group heading stands light on light.
                          color: style.headerTextColor || readableTextColor(style.headerBackgroundColor)
                        }}
                      >
                        {group.label ? resolveI18n(group.label, t) : ''}
                      </th>
                    ))}
                  </tr>
                )}
                {showFieldValueHeader && (
                  <tr style={{
                    backgroundColor: style.headerBackgroundColor,
                    color: style.headerTextColor || readableTextColor(style.headerBackgroundColor)
                  }}>
                    {Array.from({ length: columnCount }, (_, columnIndex) => (
                      <React.Fragment key={`cvt-head-${columnIndex}`}>
                        <th style={{
                          padding: cellPad,
                          textAlign: 'left',
                          borderBottom: `1px solid ${style.borderColor}`,
                          borderLeft: columnDivider(columnIndex),
                          width: labelColumnWidth,
                          fontSize: style.fontSize, // Apply header font size
                          backgroundColor: style.headerBackgroundColor, // Ensure header background for sticky
                          // Text colour with the background, otherwise the
                          // header cell inherits and stands dark on dark.
                          color: style.headerTextColor || readableTextColor(style.headerBackgroundColor)
                        }}>
                          {style.headerFormatMode === 'custom'
                            ? (style.labelHeaderTitle || 'Field')
                            : 'Field'}
                        </th>
                        <th style={{
                          padding: cellPad,
                          textAlign: 'left',
                          borderBottom: `1px solid ${style.borderColor}`,
                          width: valueColumnWidth,
                          fontSize: style.fontSize, // Apply header font size
                          backgroundColor: style.headerBackgroundColor, // Ensure header background for sticky
                          // Text colour with the background, otherwise the
                          // header cell inherits and stands dark on dark.
                          color: style.headerTextColor || readableTextColor(style.headerBackgroundColor)
                        }}>
                          {style.headerFormatMode === 'custom'
                            ? (style.valueHeaderTitle || 'Value')
                            : 'Value'}
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                )}
              </thead>
            )}
            <tbody>
              {gridRows.map((cells, index) => (
                <tr key={`cvt-row-${index}`}>
                  {cells.map((row, columnIndex) => (
                    row ? (
                      <React.Fragment key={row.id}>
                        <td style={{
                          padding: cellPad,
                          borderBottom: `1px solid ${style.borderColor}`,
                          borderLeft: columnDivider(columnIndex),
                          fontWeight: 500,
                          backgroundColor: style.rowBackgroundColor,
                          color: readableTextColor(style.rowBackgroundColor),
                          fontSize: style.labelFontSize, // Apply label font size
                          ...getRowStyle(row, index % 2 === 1)
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center' }}
                               title={row.tooltip
                                 ? substituteVars(resolveI18n(row.tooltip, t), selectedData)
                                 : undefined}>
                            {renderIcon(row.icon)}
                            {resolveI18n(row.label, t)}
                            {row.tooltip && (
                              <HelpCircle size={12} style={{ marginLeft: 4, opacity: 0.45 }} />
                            )}
                          </div>
                        </td>
                        <td style={{
                          padding: cellPad,
                          borderBottom: `1px solid ${style.borderColor}`,
                          fontSize: style.valueFontSize, // Apply value font size
                          ...getRowStyle(row, index % 2 === 1)
                        }}
                            title={row.tooltip
                              ? substituteVars(resolveI18n(row.tooltip, t), selectedData)
                              : undefined}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6,
                            width: row.variables.some(variable => variable.valueType === 'progress') ? '100%' : undefined }}>
                            {renderedValues[row.id] || <span>-</span>}
                            {/* Copy on the field itself - without a detour through a
                                concatenation nobody sets up for a single field. */}
                            {row.copyable && !row.concatenation?.copy?.enabled && (
                              <button
                                type="button"
                                title={t('copy', { defaultValue: 'Copy' })}
                                onClick={() => {
                                  const value = cellValueAsText(row);
                                  if (!value) return;
                                  copyToClipboard(value);
                                  setCopyStatus(prev => ({ ...prev, [row.id]: true }));
                                  setTimeout(() => setCopyStatus(prev => ({ ...prev, [row.id]: false })), 2000);
                                }}
                                style={{
                                  color: 'var(--apb-text, #4a5058)', background: 'none', border: 'none', padding: 0,
                                  cursor: 'pointer', opacity: copyStatus[row.id] ? 1 : 0.4,
                                  display: 'inline-flex', alignItems: 'center'
                                }}
                              >
                                {copyStatus[row.id] ? <Check size={12} /> : <Copy size={12} />}
                              </button>
                            )}
                          </span>
                        </td>
                      </React.Fragment>
                    ) : (
                      <React.Fragment key={`cvt-empty-${index}-${columnIndex}`}>
                        <td style={{ ...getEmptyCellStyle(index), borderLeft: columnDivider(columnIndex) }} />
                        <td style={getEmptyCellStyle(index)} />
                      </React.Fragment>
                    )
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
