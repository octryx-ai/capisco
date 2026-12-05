import React from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import type { DatasetFields, Grain } from '../../../chartquery/types';
import { GRAINS } from '../../../chartquery/types';
import type { BuilderState } from '../../chartbuilder/state';
import { typeInfo } from '../../chartbuilder/state';
import { allowedUse } from '../../chartbuilder/spec';
import { applyFieldUse } from '../../chartbuilder/actions';
import { grainLabels } from '../../chartbuilder/texts';
import { Chip, Slot } from './Slot';
import { FieldPicker } from './FieldPicker';
import { Popover } from './Popover';
import type { TFunc } from '../../../../utils/translateFunction';

interface Props {
  state: BuilderState;
  setState: (s: BuilderState) => void;
  fields: DatasetFields | null;
}

const labelOf = (fields: DatasetFields | null, name: string) => fields?.fields.find(f => f.name === name)?.label || name;

/** The Top N of the series (or of a category axis without series), shown where it applies. */
const topText = (t: TFunc, state: BuilderState) =>
  state.topN ? t('widgetEditor.slot.topN', { defaultValue: 'top {{n}}', n: state.topN.count }) : '';

/** "Split by": the x axis - a time field per day / hour ..., or a category (a bar per customer category). */
export const SplitSlot: React.FC<Props> = ({ state, setState, fields }) => {
  const { t } = useTranslation();
  const info = typeInfo(state.type);
  const grains = grainLabels(t);
  const label = t('widgetEditor.slot.split', { defaultValue: 'Split by' });
  const xField = fields?.fields.find(f => f.name === state.x?.column);
  const time = xField ? xField.type === 'time' : !!state.x?.grain;
  if (info.x === 'none') {
    return <Slot label={label} note={t('widgetEditor.slot.splitNone', { defaultValue: 'One number - no split' })} />;
  }
  return (
    <Slot
      label={label}
      addLabel={t('widgetEditor.slot.addSplit', { defaultValue: 'Choose how to split' })}
      picker={
        state.x
          ? null
          : close => (
              <FieldPicker
                label={label}
                fields={fields}
                accept={f => allowedUse(f, 'x') && (info.timeX || f.type !== 'time')}
                onPick={p => {
                  const f = p.kind === 'field' ? fields?.fields.find(x => x.name === p.name) : undefined;
                  if (f) setState(applyFieldUse(state, f, 'x'));
                }}
                onClose={close}
              />
            )
      }
    >
      {!state.x && (
        <span className="apb-cb-slot__empty">
          {info.x === 'optional'
            ? t('widgetEditor.slot.splitOptional', { defaultValue: 'optional, e.g. per day' })
            : t('widgetEditor.slot.splitEmpty', { defaultValue: 'e.g. per day, per customer category' })}
        </span>
      )}
      {state.x && (
        <Chip
          label={t('widgetEditor.slot.settingsOf', { defaultValue: 'Settings of {{name}}', name: labelOf(fields, state.x.column) })}
          text={
            <>
              {labelOf(fields, state.x.column)}
              {time && <span className="apb-we-chip__sub">{grains[state.x.grain || 'day']}</span>}
            </>
          }
          panel={close => (
            <Popover label={labelOf(fields, state.x!.column)} onClose={close}>
              {time && (
                <label className="apb-cb-field">
                  {t('chartBuilder.chart.grain', { defaultValue: 'Time grain' })}
                  <select
                    value={state.x!.grain || 'day'}
                    onChange={e => setState({ ...state, x: { column: state.x!.column, grain: e.target.value as Grain } })}
                  >
                    {(fields?.capabilities?.grains || GRAINS).map(g => (
                      <option key={g} value={g}>
                        {grains[g]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                type="button"
                className="apb-cb-btn apb-cb-btn--small"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => {
                  setState({ ...state, x: null });
                  close();
                }}
              >
                <Trash2 size={13} aria-hidden="true" /> {t('chartBuilder.remove', { defaultValue: 'Remove' })}
              </button>
            </Popover>
          )}
        />
      )}
      {state.x && !time && !state.groupBy.length && state.topN && <span className="apb-cb-muted">{topText(t, state)}</span>}
    </Slot>
  );
};

/** "Colour by": the series - one line / bar colour per value of a field. */
export const SeriesSlot: React.FC<Props> = ({ state, setState, fields }) => {
  const { t } = useTranslation();
  const info = typeInfo(state.type);
  // a chart colours its series; a table, heatmap or flow takes the field as a further level
  const label =
    info.widget === 'chart' ? t('widgetEditor.slot.series', { defaultValue: 'Colour by' }) : t('widgetEditor.slot.alsoBy', { defaultValue: 'Also by' });
  if (info.groupsMax === 0) {
    return <Slot label={label} note={t('widgetEditor.slot.seriesNone', { defaultValue: 'not used by this display' })} />;
  }
  return (
    <Slot
      label={label}
      addLabel={t('widgetEditor.slot.addSeries', { defaultValue: 'Choose a field for the colours' })}
      picker={
        state.groupBy.length < info.groupsMax
          ? close => (
              <FieldPicker
                label={label}
                fields={fields}
                accept={f => allowedUse(f, 'group') && f.name !== state.x?.column && !state.groupBy.includes(f.name)}
                onPick={p => {
                  const f = p.kind === 'field' ? fields?.fields.find(x => x.name === p.name) : undefined;
                  if (f) setState(applyFieldUse(state, f, 'group'));
                }}
                onClose={close}
              />
            )
          : null
      }
    >
      {!state.groupBy.length && (
        <span className="apb-cb-slot__empty">
          {info.groupsMin > 0
            ? t('widgetEditor.slot.seriesNeeded', { defaultValue: 'needed by this display' })
            : t('widgetEditor.slot.seriesEmpty', { defaultValue: 'optional, e.g. by status' })}
        </span>
      )}
      {state.groupBy.map((g, i) => (
        <Chip
          key={g}
          tone={i < info.groupsMax ? 'plain' : 'muted'}
          label={t('widgetEditor.slot.settingsOf', { defaultValue: 'Settings of {{name}}', name: labelOf(fields, g) })}
          text={labelOf(fields, g)}
          panel={close => (
            <Popover label={labelOf(fields, g)} onClose={close}>
              <button
                type="button"
                className="apb-cb-btn apb-cb-btn--small"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => {
                  setState({ ...state, groupBy: state.groupBy.filter(x => x !== g) });
                  close();
                }}
              >
                <Trash2 size={13} aria-hidden="true" /> {t('chartBuilder.remove', { defaultValue: 'Remove' })}
              </button>
            </Popover>
          )}
        />
      ))}
      {state.groupBy.length > 0 && state.topN && <span className="apb-cb-muted">{topText(t, state)}</span>}
    </Slot>
  );
};
