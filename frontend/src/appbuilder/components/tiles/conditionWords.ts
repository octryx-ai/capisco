import type { ContainerComponent } from '../../types';
import { conditionOf, plainCondition } from './conditional';
import type { TFunc } from '../../../utils/translateFunction';

/**
 * A tile's condition (properties.visibleWhen) in words where recognisable ("when there is data" / "no data"), matching
 * what generated pages write; anything else is "condition" with the expression in a tooltip. "While loading" parts are ignored.
 */

export type ConditionKind = 'data' | 'noData' | 'other';

const normalise = (when: string) => plainCondition(when)
  .replace(/\s+/g, '')
  .replace(/\?\.\[/g, '[')
  .replace(/\?\./g, '.')
  .replace(/"/g, "'");

const LOADING = String.raw`queries\.\w+\.loading`;
const withoutLoading = (expr: string) => expr
  .replace(new RegExp(`^\\(?${LOADING}\\|\\|`), '')
  .replace(new RegExp(`\\|\\|${LOADING}\\)?$`), '')
  .replace(new RegExp(`^!${LOADING}&&`), '')
  .replace(new RegExp(`&&!${LOADING}$`), '')
  .replace(/^\((.*)\)$/, '$1');

const ROWS = String.raw`queries\.\w+\.data`;
const FIRST = String.raw`queries\.\w+\.data\[0\](?:\.\w+)?`;
const DATA = [
  new RegExp(`^${ROWS}\\.length(?:>0|>=1|!==0|!=0)?$`),
  new RegExp(`^${FIRST}(?:!=null|!==null|!=undefined|!==undefined|>'')?$`),
  new RegExp(`^!!${FIRST}$`), new RegExp(`^!!${ROWS}\\.length$`)
];
const NO_DATA = [
  new RegExp(`^${ROWS}\\.length(?:===0|==0|<1)$`), new RegExp(`^!${ROWS}\\.length$`),
  new RegExp(`^${FIRST}(?:==null|===null|==undefined|===undefined|==='')$`), new RegExp(`^!${FIRST}$`)
];

export const conditionKind = (when: string): ConditionKind => {
  const expr = withoutLoading(normalise(when));
  if (DATA.some(re => re.test(expr))) return 'data';
  if (NO_DATA.some(re => re.test(expr))) return 'noData';
  return 'other';
};


/** "when there is data" / "when there is no data" / "condition". */
export const conditionWords = (when: string, t: TFunc): string => {
  const kind = conditionKind(when);
  if (kind === 'data') return t('tiles.condition.whenData', { defaultValue: 'when there is data' });
  if (kind === 'noData') return t('tiles.condition.whenNoData', { defaultValue: 'when there is no data' });
  return t('tiles.condition.custom', { defaultValue: 'condition' });
};

/**
 * Names of the alternatives on one place, for the switch "shows now: value ⇄ hint": the tile for data is the
 * "value", the one for no data the "hint", others are numbered variants. Names stay unique.
 */
export const variantNames = (members: ContainerComponent[], t: TFunc): string[] => {
  const names = members.map((member, index) => {
    const when = conditionOf(member);
    const kind = when ? conditionKind(when) : 'other';
    if (kind === 'data') return t('tiles.variant.value', { defaultValue: 'value' });
    if (kind === 'noData') return t('tiles.variant.hint', { defaultValue: 'hint' });
    return t('tiles.variant.numbered', { defaultValue: 'variant {{n}}', n: index + 1 });
  });
  return names.map((name, index) => (names.indexOf(name) !== index || names.lastIndexOf(name) !== index ? `${name} ${index + 1}` : name));
};
