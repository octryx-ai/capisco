import React from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutGrid } from 'lucide-react';
import type { Container, ContainerComponent } from '../types';
import { columnsToFreeGrid, convertBlocker } from './convert';
import { showAllAlternatives } from '../components/tiles/ConditionalSlot';
import './freegrid.css';

/** A tile's height as the editor draws it: its content area (the tools float above it). */
const measuredHeight = (root: HTMLElement | null, component: ContainerComponent): number | undefined => {
  const tile = root?.querySelector(`[data-column-item="${CSS.escape(component.id)}"]`);
  const content = tile?.querySelector(':scope > [data-flow-height]') as HTMLElement | null;
  const height = (content ?? (tile as HTMLElement | null))?.getBoundingClientRect().height;
  return height && height > 0 ? Math.round(height) : undefined;
};

/**
 * "Convert to free grid" on a columns section's tag (edit mode): one step, undone by Undo; where the free grid has
 * no equivalent (tabs, regions, own column widths, detail panels) it says why instead.
 */
export const ConvertToFreeGridButton: React.FC<{ container: Container; root: HTMLElement | null; onConvert: (updates: Partial<Container>) => void }> = ({
  container,
  root,
  onConvert
}) => {
  const { t } = useTranslation();
  const blocker = convertBlocker(container);
  const reason =
    blocker === 'tabs'
      ? t('freeGrid.convert.noTabs', { defaultValue: 'Not possible: the section has tabs' })
      : blocker === 'regions'
        ? t('freeGrid.convert.noRegions', { defaultValue: 'Not possible: the section has a context column' })
        : blocker === 'widths'
          ? t('freeGrid.convert.noWidths', { defaultValue: 'Not possible: the columns have their own widths' })
          : blocker === 'details'
            ? t('freeGrid.convert.noDetails', { defaultValue: 'Not possible: the section has a detail panel' })
            : null;
  const label = t('freeGrid.convert.action', { defaultValue: 'Convert to free grid' });
  return (
    <button
      type="button"
      className="apb-fg-convert"
      data-convert-free-grid={container.id}
      disabled={!!blocker}
      aria-label={reason ? `${label} - ${reason}` : label}
      title={
        reason ??
        t('freeGrid.convert.help', { defaultValue: 'Tiles keep their place and size; drag and resize freely afterwards. Undo brings the columns back.' })
      }
      onClick={event => {
        event.stopPropagation();
        if (blocker) return;
        // every alternative on a place drawn for a moment, so the one not shown now is measured too
        showAllAlternatives(true);
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            const heights = new Map(container.components.map(c => [c.id, measuredHeight(root, c)]));
            showAllAlternatives(false);
            onConvert(columnsToFreeGrid(container, component => heights.get(component.id)));
          })
        );
      }}
    >
      <LayoutGrid size={10} aria-hidden="true" />
      <span>{t('freeGrid.convert.short', { defaultValue: 'Free grid' })}</span>
    </button>
  );
};
