import { LayoutType } from '../types';

/**
 * Available layouts for containers
 */
export const AVAILABLE_LAYOUTS: LayoutType[] = [
  { id: 'grid', name: 'Grid Dashboard', cols: [] }
];

/**
 * Grid template columns by layout id (simplified for grid-only)
 */
export const getGridTemplateColumns = (layoutId: string): string => {
  return '1fr'; // All layouts use react-grid-layout now
};

/**
 * Layout details by layout id
 */
export const getContainerLayout = (layoutId: string): LayoutType => {
  const layout = AVAILABLE_LAYOUTS.find(l => l.id === layoutId);
  return layout || AVAILABLE_LAYOUTS[0];
};