import React from 'react';
import { ReferenceValue, ReferenceOptions } from '../../../../components/common/ReferenceValue';
import { ICellRendererParams } from 'ag-grid-community';
import { ExtendedColDef, ValueMapping } from '../../shared/types';
import { CountryValue, countryAlpha2, itemCountryCode } from '../../../../components/country/CountryValue';
import { ICON_CATALOG, IconRenderer } from '../../shared/iconCatalog';
import { resolveIcon } from '../../../../utils/AppIcon';
import { findMappingItem, useMappingItems } from '../../../../services/mappingListCache';
import type { MappingItemDto } from '../../../../services/MappingListService';
import { applyDisplayFormat, buildDisplayFormatContext, splitMultiValue } from '../../shared/displayFormat';
import { textColor, isDarkMode } from '../../../../utils/surface';
import { chipColors, useThemeColorMode } from '../../../../utils/themeDark';
import i18next from 'i18next';
import { resolveI18n } from '../../../../utils/textResolve';

export const ValueMappingRenderer: React.FC<ICellRendererParams> = props => {
  const { value, colDef } = props;
  const colorMode = useThemeColorMode();
  const extendedColDef = colDef as ExtendedColDef;
  const userProvidedParams = extendedColDef?.userProvidedParams;
  const mappingListId: string | undefined = (userProvidedParams as any)?.mappingListId;
  const displayFormat: string | undefined = userProvidedParams?.displayFormat;
  const multiValueSeparator: string | undefined = userProvidedParams?.multiValueSeparator;
  const wrapText: boolean = userProvidedParams?.wrapText === true;

  // Load the server-side mapping list (country, currency, ...) on demand and
  // subscribe to re-renders; both live in the shared service.
  const listItems = useMappingItems(mappingListId || '');

  if (value === undefined || value === null) return <span>-</span>;

  // Mappings: embedded locally AND from the server-side list. Both may be
  // configured at once: local entries take precedence, everything else falls back to the list.
  const localMappings = (userProvidedParams?.valueMappings || []) as ValueMapping[];
  // MappingItemDto carries customStyle as a JSON string; irrelevant for matching
  const listMappings = listItems as unknown as ValueMapping[];
  const hasMappings = localMappings.length > 0 || listMappings.length > 0;

  // MappingItemDto and ValueMapping describe the same thing but carry
  // customStyle differently (JSON text vs object). That does not matter for
  // the lookup - it only looks at the source values.
  const findMapping = (rawValue: any): ValueMapping | undefined =>
    (findMappingItem(localMappings as unknown as MappingItemDto[], rawValue) ??
      findMappingItem(listMappings as unknown as MappingItemDto[], rawValue)) as unknown as ValueMapping | undefined;

  /**
   * Cell text for a single value. Without displayFormat exactly as before; with a template the raw and
   * resolved values are combined.
   */
  const resolveLabel = (rawValue: any, mapping?: ValueMapping): string => {
    if (!displayFormat) {
      // A label may be a translation key ('t:...'), like the texts of mapping lists.
      return resolveI18n(String(mapping?.displayValue || rawValue), i18next.t.bind(i18next) as any);
    }
    if (!mapping && hasMappings) {
      return String(rawValue);
    }
    return applyDisplayFormat(displayFormat, buildDisplayFormatContext(rawValue, mapping));
  };

  const wrapStyle: React.CSSProperties = wrapText ? { whiteSpace: 'normal', wordBreak: 'break-word', lineHeight: 1.35 } : {};

  const renderSingleValue = (rawValue: any): React.ReactElement => {
    const mapping = findMapping(rawValue);

    if (!mapping) {
      const label = displayFormat && !hasMappings ? resolveLabel(rawValue) : rawValue;
      return <span style={wrapStyle}>{label}</span>;
    }

    const label = resolveLabel(rawValue, mapping);
    const tooltip = mapping.tooltip ? resolveI18n(String(mapping.tooltip), i18next.t.bind(i18next) as any) : undefined;

    // Render based on mapping type
    // Mapping colours are authored light; in dark mode a coloured chip becomes a dark tint (utils/themeDark).
    const chip = chipColors(mapping.backgroundColor || mapping.customStyle?.backgroundColor, mapping.textColor || mapping.customStyle?.color, colorMode);
    const backgroundColor = chip.background;
    const rawTextColor = chip.color;
    /**
     * The mapping list brings its own colours with it - there the background is always light, so the text
     * colour is dark. If the cell sits in dark mode WITHOUT a background of its own, exactly that is
     * unreadable: dark on dark.
     */
    const resolvedColor = backgroundColor ? rawTextColor : textColor(rawTextColor, isDarkMode());
    const iconColor = mapping.iconColor || resolvedColor;
    const iconName = mapping.iconName;
    const iconDisplayMode = mapping.iconDisplayMode || 'icon-text';

    switch (mapping.customRenderer) {
      case 'badge':
        return (
          <div
            title={tooltip}
            style={{
              display: 'inline-block',
              padding: '2px 8px',
              borderRadius: 'var(--apb-radius)',
              backgroundColor: backgroundColor || 'var(--apb-surface-alt)',
              color: resolvedColor || 'var(--apb-heading)',
              fontSize: '0.85em',
              fontWeight: 500,
              ...wrapStyle
            }}
          >
            {label}
          </div>
        );
      case 'icon': {
        const size = 16;
        let baseRenderer = iconName && ICON_CATALOG[iconName] ? ICON_CATALOG[iconName] : null;
        if (!baseRenderer && iconName) {
          // Universal resolver: a Lucide name OR a FontAwesome class ('far fa-...')
          const uni = resolveIcon(iconName);
          if (uni.Component) {
            const Comp = uni.Component;
            baseRenderer = ({ size: s = 16, color: c }: { size?: number; color?: string }) =>
              uni.source === 'lucide' ? <Comp size={s} color={c} /> : <Comp size={s} style={c ? { color: c } : undefined} />;
          }
        }
        const fallbackRenderer = (() => {
          const displayValue = (mapping.displayValue || rawValue || '').toString().toLowerCase();
          const fallbackMap: Record<string, IconRenderer | undefined> = {
            success: ICON_CATALOG['CheckCircle'],
            warning: ICON_CATALOG['AlertTriangle'],
            error: ICON_CATALOG['AlertCircle'],
            critical: ICON_CATALOG['AlertCircle'],
            info: ICON_CATALOG['Info']
          };
          return fallbackMap[displayValue] || ICON_CATALOG['Info'];
        })();
        const resolvedIconRenderer =
          baseRenderer || fallbackRenderer || (({ size: s = 16, color: c = '#656c7a' }) => <span style={{ fontSize: s, color: c }}>?</span>);
        const resolvedIcon = resolvedIconRenderer({ size, color: iconColor || '#656c7a' });

        const showText = iconDisplayMode !== 'icon';

        return (
          <div
            style={{
              display: 'inline-flex',
              alignItems: wrapText ? 'flex-start' : 'center',
              gap: '6px',
              padding: backgroundColor ? '4px 8px' : 0,
              borderRadius: backgroundColor ? '12px' : 0,
              backgroundColor: backgroundColor || 'transparent',
              color: resolvedColor || 'var(--apb-heading)'
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>{resolvedIcon}</span>
            {showText && label && <span style={wrapStyle}>{label}</span>}
          </div>
        );
      }
      case 'country':
      case 'flag': {
        // A country (list entry marked 'country', or the older 'flag'): flag, name in the viewer's language, code
        const code = itemCountryCode(mapping as any) || countryAlpha2(mapping.displayValue) || countryAlpha2(rawValue);
        return displayFormat ? (
          <CountryValue value={code ?? rawValue} label={label} fallbackLabel={label} showCode={false} />
        ) : (
          <CountryValue value={code ?? rawValue} fallbackLabel={label} />
        );
      }
      case 'button':
        return (
          <button
            onClick={e => {
              e.stopPropagation();
              console.log('Mapped button clicked:', rawValue, mapping);
            }}
            style={{
              padding: '2px 8px',
              backgroundColor: mapping.customStyle?.backgroundColor || 'var(--apb-surface-alt)',
              color: mapping.customStyle?.color || 'var(--apb-heading)',
              border: '1px solid var(--apb-border)',
              borderRadius: 'var(--apb-radius-sm)',
              cursor: 'pointer',
              fontSize: '0.85em',
              ...wrapStyle
            }}
          >
            {label}
          </button>
        );
      default:
        return (
          <span title={tooltip} style={wrapStyle}>
            {label}
          </span>
        );
    }
  };

  const referenceOptions = userProvidedParams as ReferenceOptions;
  if (referenceOptions?.referencePresentation) {
    const parts = multiValueSeparator ? splitMultiValue(value, multiValueSeparator) : [value];
    return (
      <>
        {parts.map((raw, i) => (
          <ReferenceValue
            key={i}
            value={raw}
            mappingListId={mappingListId}
            localItems={localMappings}
            options={referenceOptions}
            labelOverride={displayFormat ? item => applyDisplayFormat(displayFormat, buildDisplayFormatContext(raw, item as ValueMapping)) : undefined}
          />
        ))}
      </>
    );
  }

  if (!multiValueSeparator) {
    return renderSingleValue(value);
  }

  // Multi-value cell: separate entries instead of one truncated line
  const parts = splitMultiValue(value, multiValueSeparator);
  return (
    <div className="aggrid-multi-value" style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '2px 0', width: '100%' }}>
      {parts.map((part, index) => (
        <div key={`${part}-${index}`} style={{ whiteSpace: wrapText ? 'normal' : 'nowrap', lineHeight: 1.35 }}>
          {renderSingleValue(part)}
        </div>
      ))}
    </div>
  );
};
