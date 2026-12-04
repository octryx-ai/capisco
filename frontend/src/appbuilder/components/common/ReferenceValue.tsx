import { useTranslation } from 'react-i18next';
import { AppIcon } from '../../utils/AppIcon';
import { usePagePresentation } from '../../utils/usePagePresentation';
import { useMappingItems } from '../../services/mappingListCache';
import './referenceValue.css';
import { resolveI18n } from '../../utils/textResolve';
import { CountryValue, itemCountryCode } from '../country/CountryValue';
import { DARK_REFERENCE_FILL_FACTOR } from '../../utils/themeDark';

import { ReferenceItem, ReferenceOptions, referenceItem, referenceLabel, mixReferenceColor, readableReferenceColor } from '../../utils/referencePresentation';
export { referenceItem, referenceLabel, mixReferenceColor, readableReferenceColor } from '../../utils/referencePresentation';
export type { ReferenceItem, ReferenceOptions } from '../../utils/referencePresentation';
/** Explicit opt-in; central items remain authoritative and unknown values stay raw. */
export function ReferenceValue({
  value,
  mappingListId,
  localItems = [],
  options = {},
  labelOverride
}: {
  value: unknown;
  mappingListId?: string;
  localItems?: ReferenceItem[];
  options?: ReferenceOptions;
  labelOverride?: (item?: ReferenceItem) => string;
}) {
  const { t } = useTranslation();
  const items = useMappingItems(mappingListId || '');
  const item =
    mappingListId && options.mappingPrecedence !== 'local'
      ? referenceItem(items, value, options.referenceLookup)
      : referenceItem(localItems, value, options.referenceLookup) || referenceItem(items, value, options.referenceLookup);
  const theme = usePagePresentation();
  // A country entry shows as a country (flag, name, code), whatever the presentation.
  const country = item?.customRenderer === 'country' || item?.customRenderer === 'flag' ? itemCountryCode(item as any) : null;
  const surface = theme.surfaceColor || '#ffffff';
  let custom: Record<string, string> = {};
  try {
    custom = typeof item?.customStyle === 'string' ? JSON.parse(item.customStyle) : item?.customStyle || {};
  } catch {
    /* Invalid legacy styling cannot break a value. */
  }
  const rawLabel = labelOverride ? labelOverride(item) : referenceLabel(value, item, options.referenceLabel);
  // Only controlled reference labels can be translation keys. Never interpret
  // an unknown source value (for example a user name) as configuration.
  const label = item && options.referenceLabel !== 'source' && !labelOverride ? resolveI18n(rawLabel, t) : rawLabel;
  const displayTitle = item?.displayValue ? resolveI18n(item.displayValue, t) : label;
  const compact = options.referencePresentation === 'compact' && !!item;
  // On a dark surface a 10 % wash disappears; dark mode uses a stronger one (utils/themeDark).
  const fillWeight = (Number(theme.referenceFillStrength || 10) / 100) * (theme.colorMode === 'dark' ? DARK_REFERENCE_FILL_FACTOR : 1);
  const fill = compact ? mixReferenceColor(item?.backgroundColor || custom.backgroundColor, surface, fillWeight) : surface;
  const color = readableReferenceColor(item?.textColor || custom.color, fill);
  const iconColor = readableReferenceColor(item?.iconColor || item?.textColor || custom.color, fill, 3);
  const showIcon = compact && !!item?.iconName;
  if (country) return <CountryValue value={country} fallbackLabel={label} />;
  return (
    <span
      className={`apb-reference-value${compact ? ' is-compact' : ''}`}
      title={options.referenceLabel === 'source' ? label : displayTitle}
      data-reference-matched={!!item}
      style={
        compact
          ? {
              backgroundColor: fill,
              color,
              borderColor: mixReferenceColor(item?.backgroundColor || item?.iconColor, surface, Number(theme.referenceBorderStrength || 32) / 100)
            }
          : undefined
      }
    >
      {showIcon && (
        <span className="apb-reference-icon" aria-hidden="true">
          <AppIcon legacyAliases icon={item.iconName} size={Number.parseInt(theme.referenceIconSize || '14', 10)} color={iconColor} />
        </span>
      )}
      <span className="apb-reference-label">{label}</span>
    </span>
  );
}
