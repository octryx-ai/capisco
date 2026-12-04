import React from 'react';
import { useTranslation } from 'react-i18next';
import { Crosshair, LineChart, SlidersHorizontal } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { observedText } from './observedText';
import { RocTooltipFields } from './RocTooltipFields';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';
import { joinSet, labelScoreFields, positiveValueField } from '../../components/props/fields/specs/analyticsB';

/**
 * Properties of the ROC curve. Two modes: the existing ROC/AUC (pre-computed
 * points fprField/tprField take precedence over computing from raw data
 * labelField/scoreField) and observed points only (with axis and tooltip settings).
 */
export const RocProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const text = observedText(t);
  const p = component.properties || {};
  const observed = p.curveMode === 'observed';
  const card = { component, containerId, onUpdateComponent };
  const isObserved = (props: Record<string, any>) => props.curveMode === 'observed';
  const precomputed = (props: Record<string, any>) => !!props.fprField && !!props.tprField;

  const fields: FieldItem[] = [
    {
      kind: 'select',
      key: 'curveMode',
      label: text.mode,
      fallback: 'legacy',
      options: [
        { value: 'legacy', label: text.legacy },
        { value: 'observed', label: text.observed }
      ]
    },
    { kind: 'note', text: text.note, when: isObserved },
    { key: 'seriesField', label: text.series, placeholder: 'score_name', when: isObserved },
    {
      kind: 'select',
      key: 'seriesFormat',
      label: text.seriesFormat,
      fallback: 'text',
      when: isObserved,
      options: [
        { value: 'text', label: text.seriesText },
        { value: 'tenant', label: text.seriesTenant }
      ]
    },
    { key: 'pointOrderField', label: text.order, placeholder: 'point_order', when: isObserved },
    {
      kind: 'group',
      title: t('props.receiverOperatingCurve.rawSection', { defaultValue: 'Raw data (TPR/FPR are computed)' }),
      when: props => !isObserved(props),
      items: [
        ...labelScoreFields(t),
        {
          kind: 'row',
          items: [
            positiveValueField(t),
            {
              key: 'compareScoreField',
              label: t('props.receiverOperatingCurve.compareScore', { defaultValue: 'Comparison score (optional)' }),
              placeholder: t('props.receiverOperatingCurve.comparePlaceholder', { defaultValue: 'e.g. compare_score' })
            }
          ]
        },
        {
          kind: 'note',
          tone: 'warn',
          when: precomputed,
          text: t('props.receiverOperatingCurve.precomputedNotice', { defaultValue: 'Pre-computed points are set - the raw-data fields are ignored.' })
        }
      ]
    },
    {
      kind: 'group',
      title: t('props.receiverOperatingCurve.precomputedSection', { defaultValue: 'Pre-computed curve (takes precedence)' }),
      items: [
        {
          kind: 'row',
          items: [
            {
              key: 'fprField',
              label: t('props.receiverOperatingCurve.fprField', { defaultValue: 'FPR field' }),
              placeholder: t('props.receiverOperatingCurve.fprPlaceholder', { defaultValue: 'e.g. fpr' })
            },
            {
              key: 'tprField',
              label: t('props.receiverOperatingCurve.tprField', { defaultValue: 'TPR field' }),
              placeholder: t('props.receiverOperatingCurve.tprPlaceholder', { defaultValue: 'e.g. tpr' })
            }
          ]
        },
        {
          key: 'thresholdField',
          label: t('props.receiverOperatingCurve.thresholdField', { defaultValue: 'Threshold field (optional)' }),
          placeholder: t('props.receiverOperatingCurve.thresholdPlaceholder', { defaultValue: 'e.g. threshold' })
        }
      ]
    }
  ];

  const axes: FieldItem[] = [
    {
      kind: 'row',
      items: [
        { key: 'fprAxisLabel', label: 'FPR: ' + text.label, placeholder: 'FPR' },
        { key: 'tprAxisLabel', label: 'TPR: ' + text.label, placeholder: 'TPR' }
      ]
    },
    {
      kind: 'select',
      key: 'pointGeometry',
      label: text.geometry,
      fallback: 'points',
      options: [
        { value: 'points', label: text.points },
        { value: 'stepAfter', label: text.after },
        { value: 'stepBefore', label: text.before }
      ]
    },
    {
      kind: 'select',
      key: 'xScale',
      label: text.scale,
      fallback: 'linear',
      options: [
        { value: 'linear', label: text.linear },
        { value: 'log', label: text.log }
      ]
    },
    {
      kind: 'row',
      items: [
        { key: 'fprMin', label: text.min, placeholder: p.xScale === 'log' ? '0.0001' : '0' },
        { key: 'fprMax', label: text.max, placeholder: '1' }
      ]
    },
    { key: 'fprTicks', label: text.ticks, placeholder: p.xScale === 'log' ? '0.001,0.003,0.01,0.03' : '0,0.25,0.5,0.75,1', hint: text.ticksHint },
    { kind: 'note', text: text.zoom }
  ];

  const display: FieldItem[] = [
    {
      kind: 'row',
      items: [
        {
          key: 'seriesLabel',
          label: t('props.receiverOperatingCurve.seriesName', { defaultValue: 'Series name' }),
          placeholder: t('props.receiverOperatingCurve.seriesNamePlaceholder', { defaultValue: 'e.g. model score' })
        },
        {
          key: 'compareLabel',
          label: t('props.receiverOperatingCurve.compareName', { defaultValue: 'Comparison name' }),
          placeholder: t('props.receiverOperatingCurve.compareNamePlaceholder', { defaultValue: 'e.g. baseline' })
        }
      ]
    },
    {
      key: 'maxPoints',
      label: t('props.receiverOperatingCurve.maxPoints', { defaultValue: 'Max. curve points' }),
      placeholder: '200',
      disabled: isObserved,
      hint: observed ? undefined : t('props.receiverOperatingCurve.aucHint', { defaultValue: 'AUC is always computed at full resolution.' })
    }
  ];

  return (
    <>
      <DataSourceSection
        id="roc.data"
        component={component}
        containerId={containerId}
        onUpdateComponent={onUpdateComponent}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          selectionSource: t('props.common.selectionSourceListenTo', { defaultValue: 'Selection source (listenTo)' }),
          rowLimitPlaceholder: '20000'
        }}
      />
      <SpecSection
        id="roc.fields"
        defaultOpen
        titleSlot
        icon={<LineChart />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        {...card}
        summary={props =>
          joinSet(
            isObserved(props) ? text.observed : text.legacy,
            precomputed(props) ? `${props.fprField} / ${props.tprField}` : [props.labelField, props.scoreField].filter(Boolean).join(' / ')
          )
        }
      >
        {observed && (
          <RocTooltipFields
            value={p.tooltipFields}
            text={text}
            onChange={json => onUpdateComponent(component.id, containerId, { properties: { ...component.properties, tooltipFields: json } })}
          />
        )}
      </SpecSection>
      {observed && (
        <SpecSection
          id="roc.axes"
          icon={<Crosshair />}
          title={t('props.panel.axesSection', { defaultValue: 'Axes' })}
          items={axes}
          {...card}
          summary={props =>
            joinSet(
              props.xScale === 'log' ? text.log : text.linear,
              props.fprMin || props.fprMax ? `FPR ${props.fprMin || (props.xScale === 'log' ? '0.0001' : '0')}–${props.fprMax || '1'}` : ''
            )
          }
        />
      )}
      <SpecSection
        id="roc.display"
        icon={<SlidersHorizontal />}
        title={t('props.panel.displaySection', { defaultValue: 'Display' })}
        items={display}
        {...card}
        summary={props => joinSet(props.seriesLabel, props.compareLabel)}
      />
    </>
  );
};

export default RocProperties;
