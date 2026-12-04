import { useCallback, useMemo } from 'react';
import type { VizTheme } from '../../viz/theme';
import { seriesColor } from '../../viz';
import { findMappingItem } from '../../services/mappingListCache';
import { categoryColors, safeColor, type EventRow } from './eventModel';
import { categoryLooks, neutralInk, statusLevel } from './look/tokens';

/** Colours of the timeline's categories (classic drawing) and their looks in the styled views: colour, status level and label. */
export function useTimelineLooks(events: EventRow[], inline: Record<string, string>, listItems: Parameters<typeof findMappingItem>[0], theme: VizTheme) {
  const categories = useMemo(() => {
    const seen: string[] = [];
    events.forEach(e => {
      if (e.category && !seen.includes(e.category)) seen.push(e.category);
    });
    return seen;
  }, [events]);
  const colors = useMemo(
    () =>
      categoryColors(
        categories,
        inline,
        category => {
          const item = findMappingItem(listItems, category);
          return item ? { label: item.displayValue, color: item.backgroundColor || item.iconColor || item.textColor } : undefined;
        },
        theme.status as Record<string, string>,
        index => seriesColor(theme, index)
      ),
    [categories, inline, listItems, theme]
  );
  const colorOf = useCallback((category: string) => colors.get(category)?.color || theme.categorical[0], [colors, theme]);
  // Styled views: an explicit colour wins, else the house status colour of the category's level
  const looks = useMemo(
    () =>
      categoryLooks(
        categories,
        category => {
          const pinned = inline[category];
          const item = findMappingItem(listItems, category);
          const color =
            (pinned && (theme.status as Record<string, string>)[pinned]) ||
            safeColor(pinned) ||
            safeColor(item?.backgroundColor || item?.iconColor || item?.textColor) ||
            null;
          return { color, label: item?.displayValue };
        },
        theme,
        index => seriesColor(theme, index)
      ),
    [categories, inline, listItems, theme]
  );
  const lookOf = useCallback(
    (category: string) => looks.get(category) || { color: neutralInk(theme), level: statusLevel(category), label: category },
    [looks, theme]
  );
  return { categories, colors, colorOf, looks, lookOf };
}
