import { CheckboxRenderer } from './CheckboxRenderer';
import { FlagRenderer } from './FlagRenderer';
import { ProgressRenderer } from './ProgressRenderer';
import { BadgeRenderer } from './BadgeRenderer';
import { ButtonRenderer } from './ButtonRenderer';
import { IconRenderer } from './IconRenderer';
import { ValueMappingRenderer } from './ValueMappingRenderer';
import { ColorScaleRenderer } from './ColorScaleRenderer';
import { TenantRenderer } from './TenantRenderer';
import { TranslatedTextRenderer } from './TranslatedTextRenderer';

export {
  CheckboxRenderer,
  FlagRenderer,
  ProgressRenderer,
  BadgeRenderer,
  ButtonRenderer,
  IconRenderer,
  ValueMappingRenderer,
  ColorScaleRenderer,
  TenantRenderer,
  TranslatedTextRenderer
};

/** The cell renderers the grid knows by name (AG Grid `components`); one stable object for every table. */
export const TABLE_CELL_RENDERERS = {
  CheckboxRenderer,
  FlagRenderer,
  ProgressRenderer,
  BadgeRenderer,
  ButtonRenderer,
  IconRenderer,
  ValueMappingRenderer,
  ColorScaleRenderer,
  TenantRenderer,
  TranslatedTextRenderer
};
