import type { FieldItem } from '../../components/props';
import type { TFunc } from '../../../utils/translateFunction';

/** Panel field of a widget's own palette: a name from the list, one colour or a comma separated list of colours. */
export const paletteField = (t: TFunc): FieldItem => ({
  key: 'palette',
  label: t('props.visualization.palette', { defaultValue: 'Palette' }),
  placeholder: 'accent',
  hint: t('props.visualization.paletteHint', {
    defaultValue:
      'A name (blue, green, teal, red, orange, purple, grey, accent = the page colour), one colour (#b42318) or a list (#1c7a52,#eda100,#c02f2f). Sets the colour ramp; a list also sets the category colours.'
  })
});
