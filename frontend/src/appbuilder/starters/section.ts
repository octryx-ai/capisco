import type { Container, ContainerComponent } from '../types';
import { newGridSection } from '../freegrid/sections';
import { REFERENCE_WIDTH } from '../freegrid/model';

/**
 * New sections from templates and imports are what "Add section" creates: the free grid (appbuilder/freegrid) -
 * tiles keep their place in gridX / gridY / gridWidth / gridHeight (px on the 1200 px reference), fill up, and a
 * section can carry a title and start folded. Tiles keep columnSpan as well, so a columns section takes them too.
 */
export const newSection = (fields: Partial<Container> = {}): Container => newGridSection(fields);

/** Start height of a tile on the free grid by its kind (px): figures low, tables high. */
const START_HEIGHT: Record<string, number> = { bignumber: 170, stat: 170, bullet: 200, aggrid: 340, text: 120, heading: 70 };

/** A tile with its size on the free grid: its 12-column span as width, the start height of its kind. */
export const withGridSize = (tile: ContainerComponent): ContainerComponent => {
  const span = Math.min(12, Math.max(1, Number(tile.columnSpan) || 6));
  return {
    ...tile,
    gridWidth: tile.gridWidth ?? Math.round((span / 12) * REFERENCE_WIDTH),
    gridHeight: tile.gridHeight ?? START_HEIGHT[tile.type] ?? 300
  };
};
