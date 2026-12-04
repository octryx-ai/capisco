import type { TFunction } from 'i18next';
import { ReferenceValue } from '../../components/common/ReferenceValue';
import { appUrl } from '../../../basePath';
import React from 'react';
import { replaceVariables, formatValue, concatenateVariables, applyMappingWithStyling } from './contentViewTablePresentation';
import { TableRow } from './types';
import { LinkRenderer, BadgeRenderer, ProgressRenderer, FlagRenderer } from './renderers';
import { showNotification } from '../../utils/notification';
import { iconComponent } from '../../components/common/TitleIcon';
import { Copy, ExternalLink } from 'lucide-react';
import { isMaskedValue } from '../../../privacy/maskedValue';
import type { StyleRecord } from './ContentViewTableComponent';
import { copyToClipboard } from './copyCellValue';
import { getBulletSymbolForIndex } from './bulletSymbol';

interface UseContentViewValueRenderingOptions {
  selectedData: any;
  setCopyStatus: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  t: TFunction<'translation', undefined>;
  copyStatus: Record<string, boolean>;
}

export function useContentViewValueRendering({ selectedData, setCopyStatus, t, copyStatus }: UseContentViewValueRenderingOptions) {
  const renderConcatenatedValue = async (row: TableRow) => {
    if (!selectedData) {
      return <span>-</span>;
    }

    // Concatenate the variables
    const concatenatedValue = await concatenateVariables(row.variables, selectedData, row.concatenation);

    // Internal link: a blue reference to another App Builder page, with the
    // parameters taken from the current data row. Same semantics as the
    // linkColumns of the grid component.
    if (row.concatenation?.link?.enabled && row.concatenation.link.linkType === 'page' && row.concatenation.link.pageId) {
      const linkCfg = row.concatenation.link;
      const qp = new URLSearchParams();
      const paramMap = linkCfg.params || {};
      // Field values come from the widget's own data first, otherwise from
      // the global row selection: a detail query often selects only the columns
      // it displays, while the key sits in the grid row.
      const globalRow = (window as any).capiscoSelectedRow;
      Object.keys(paramMap).forEach(k => {
        const field = paramMap[k];
        let v = selectedData ? (selectedData as any)[field] : undefined;
        if ((v === undefined || v === null) && globalRow) {
          v = globalRow[field];
        }
        if (v !== undefined && v !== null) {
          qp.append(k, String(v));
        }
      });
      // Fixed values (e.g. which column the target page should filter on) -
      // same semantics as the constParams of the grid component's linkColumns.
      const constMap = linkCfg.constParams || {};
      Object.keys(constMap).forEach(k => qp.append(k, String(constMap[k])));
      const href = appUrl(`/appbuilder/${linkCfg.pageId}/view${qp.toString() ? '?' + qp.toString() : ''}`);
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <a href={href} style={{ color: 'var(--apb-primary, #2f5ba8)', textDecoration: 'underline', cursor: 'pointer' }}>
            {concatenatedValue}
          </a>
          {row.concatenation.copy?.enabled && (
            <button
              onClick={() => {
                copyToClipboard(concatenatedValue);
                setCopyStatus(prev => ({ ...prev, [row.id]: true }));
                setTimeout(() => setCopyStatus(prev => ({ ...prev, [row.id]: false })), 2000);
                showNotification(t('valueCopied', { defaultValue: 'Value copied!' }), 'success');
              }}
              style={{
                color: 'var(--apb-text, #4a5058)',
                background: 'none',
                border: '1px solid var(--apb-border, #e8e9ec)',
                borderRadius: 'var(--apb-radius-sm)',
                padding: '2px 6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '12px'
              }}
            >
              <Copy size={12} />
              {copyStatus[row.id] ? t('copied', { defaultValue: 'Copied' }) : row.concatenation.copy.buttonText ? row.concatenation.copy.buttonText : null}
            </button>
          )}
        </div>
      );
    }

    // If there's a link configuration, render as a link
    if (row.concatenation?.link?.enabled && row.concatenation.link.urlTemplate) {
      // Replace variables in the URL template
      const url = replaceVariables(row.concatenation.link.urlTemplate, selectedData);

      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <a
            href={appUrl(url)}
            target={row.concatenation.link.target || '_blank'}
            rel="noopener noreferrer"
            style={{ color: 'var(--apb-primary, #2f5ba8)', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '4px' }}
          >
            {concatenatedValue}
            <ExternalLink size={14} />
          </a>
          {row.concatenation.copy?.enabled && (
            <button
              onClick={() => {
                copyToClipboard(concatenatedValue);
                setCopyStatus(prev => ({ ...prev, [row.id]: true }));
                setTimeout(() => setCopyStatus(prev => ({ ...prev, [row.id]: false })), 2000);
                showNotification(t('valueCopied', { defaultValue: 'Value copied!' }), 'success');
              }}
              style={{
                color: 'var(--apb-text, #4a5058)',
                background: 'none',
                border: '1px solid var(--apb-border, #e8e9ec)',
                borderRadius: 'var(--apb-radius-sm)',
                padding: '2px 6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '12px'
              }}
            >
              <Copy size={12} />
              {copyStatus[row.id] ? t('copied', { defaultValue: 'Copied' }) : row.concatenation.copy.buttonText ? row.concatenation.copy.buttonText : null}
            </button>
          )}
        </div>
      );
    }

    // If there's copy functionality but no link, render with copy button
    if (row.concatenation?.copy?.enabled) {
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>{concatenatedValue}</span>
          <button
            onClick={() => {
              copyToClipboard(concatenatedValue);
              setCopyStatus(prev => ({ ...prev, [row.id]: true }));
              setTimeout(() => setCopyStatus(prev => ({ ...prev, [row.id]: false })), 2000);
              showNotification(t('widget.valueCopied', { defaultValue: 'Value copied.' }), 'success');
            }}
            style={{
              color: 'var(--apb-text, #4a5058)',
              background: 'none',
              border: '1px solid var(--apb-border, #e8e9ec)',
              borderRadius: 'var(--apb-radius-sm)',
              padding: '2px 6px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '12px'
            }}
          >
            <Copy size={12} />
            {copyStatus[row.id] ? t('copied', { defaultValue: 'Copied' }) : row.concatenation.copy.buttonText ? row.concatenation.copy.buttonText : null}
          </button>
        </div>
      );
    }

    // Render as plain text if no special functionality
    return <span>{concatenatedValue}</span>;
  };

  // Render a single variable value based on its type (for backward compatibility)
  const renderSingleValue = async (row: TableRow) => {
    if (!selectedData || row.variables.length === 0) {
      return <span>-</span>;
    }

    // Use the first variable for backward compatibility
    const variable = row.variables[0];
    const value = selectedData[variable.name];

    if (value === undefined || value === null) {
      return <span>-</span>;
    }

    if (variable.referencePresentation && variable.mappingListId)
      return <ReferenceValue value={value} mappingListId={variable.mappingListId} options={variable} />;

    if (variable.valueType === 'stringlist') {
      const stringListFormatting = variable.formatting?.stringList;
      const separator = stringListFormatting?.separator ?? '|';
      const trimWhitespace = stringListFormatting?.trimWhitespace !== false;

      const rawText = String(value);
      const segments = rawText
        .split(separator)
        .map(segment => (trimWhitespace ? segment.trim() : segment))
        .filter(segment => segment.length > 0);

      if (segments.length === 0) {
        return <span>-</span>;
      }

      const renderedSegments = await Promise.all(
        segments.map(async (segment, index) => {
          if (!segment) {
            return null;
          }

          const bulletText = getBulletSymbolForIndex(index, stringListFormatting);
          const bulletNode = bulletText ? <span style={{ marginTop: '2px', whiteSpace: 'pre' }}>{bulletText}</span> : null;

          if (variable.mappingListId) {
            const mappingResult = await applyMappingWithStyling(segment, variable.mappingListId);
            const styles: StyleRecord = {
              backgroundColor: mappingResult.backgroundColor,
              color: mappingResult.textColor,
              padding: mappingResult.backgroundColor ? '2px 6px' : undefined,
              borderRadius: mappingResult.backgroundColor ? '4px' : undefined,
              display: 'inline-flex',
              alignItems: 'center',
              gap: mappingResult.iconName ? '6px' : undefined
            };

            const renderIcon = () => {
              const Icon = iconComponent(mappingResult.iconName);
              return Icon ? <Icon size={14} style={{ color: mappingResult.iconColor }} /> : null;
            };

            return (
              <div key={`${segment}-${index}`} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {bulletNode}
                <span style={styles}>
                  {renderIcon()}
                  {mappingResult.displayValue}
                </span>
              </div>
            );
          }

          return (
            <div key={`${segment}-${index}`} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {bulletNode}
              <span>{segment}</span>
            </div>
          );
        })
      );

      return <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>{renderedSegments.filter(Boolean)}</div>;
    }

    switch (variable.valueType) {
      case 'link':
        return <LinkRenderer value={String(value)} formatting={variable.formatting?.link} data={selectedData} />;

      case 'badge':
        return <BadgeRenderer value={String(value)} formatting={variable.formatting?.badge} data={selectedData} />;

      case 'progress':
        return <ProgressRenderer value={String(value)} formatting={variable.formatting?.progress} data={selectedData} />;

      case 'flag':
        return <FlagRenderer value={String(value)} />;

      case 'email':
        // a masked address (personal data masking) is shown, never linked
        if (isMaskedValue(value)) return <span>{String(value)}</span>;
        return (
          <a href={`mailto:${value}`} style={{ color: 'var(--apb-primary, #2f5ba8)', textDecoration: 'none' }}>
            {value}
          </a>
        );

      case 'phone':
        // a masked number would dial its visible digits and tag - shown, never linked
        if (isMaskedValue(value)) return <span>{String(value)}</span>;
        return (
          <a href={`tel:${value}`} style={{ color: 'var(--apb-primary, #2f5ba8)', textDecoration: 'none' }}>
            {value}
          </a>
        );

      case 'image':
        return <img src={String(value)} alt={row.label} style={{ maxWidth: '100%', maxHeight: '100px' }} />;

      default:
        // For other types, check for mapping first to get icons
        if (variable.mappingListId) {
          // Styling (icon, colours) comes from the mapping list; the text is
          // built by formatValue from the RAW value - only then can the display
          // template ${sourceValue}/${displayValue}/${textValue} resolve.
          const mappingResult = await applyMappingWithStyling(String(value), variable.mappingListId);
          const formattedValue = await formatValue(String(value), variable, selectedData);

          // Render with icon if available
          if (mappingResult.iconName) {
            return (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: mappingResult.backgroundColor,
                  color: mappingResult.textColor,
                  padding: mappingResult.backgroundColor ? '4px 8px' : '0',
                  borderRadius: mappingResult.backgroundColor ? '4px' : '0'
                }}
              >
                {(() => {
                  const Icon = iconComponent(mappingResult.iconName);
                  return Icon ? <Icon size={16} style={{ color: mappingResult.iconColor }} /> : null;
                })()}
                <span>{formattedValue}</span>
              </div>
            );
          }

          return <span>{formattedValue}</span>;
        } else {
          // No mapping, just format the value
          const formattedValue = await formatValue(String(value), variable, selectedData);
          return <span>{formattedValue}</span>;
        }
    }
  };

  return {
    renderConcatenatedValue,
    renderSingleValue
  };
}
