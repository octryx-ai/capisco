import type { TableStyle } from '../../types';

/** What every style-editing section of the panel gets: the parsed style and its writer. */
export interface StyleSectionProps {
  style: TableStyle;
  onUpdateStyle: (style: TableStyle) => void;
}
