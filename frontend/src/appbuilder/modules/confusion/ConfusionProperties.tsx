import React from 'react';
import { useTranslation } from 'react-i18next';
import { Grid, MousePointerClick } from 'lucide-react';
import { ComponentPropertiesProps } from '../registry';
import { DataSourceSection, FieldItem, SpecSection } from '../../components/props';
import { joinSet, labelScoreFields, positiveValueField } from '../../components/props/fields/specs/analyticsB';

/**
 * Properties of the confusion matrix. Pre-computed cells (tp/fp/fn/tn) take
 * precedence over computing from raw data at a threshold.
 */
export const ConfusionProperties: React.FC<ComponentPropertiesProps> = ({ component, containerId, onUpdateComponent, datasets = [] }) => {
  const { t } = useTranslation();
  const card = { component, containerId, onUpdateComponent };
  const precomputed = (p: Record<string, any>) => !!p.tpField && !!p.fpField && !!p.fnField && !!p.tnField;
  const sliderOn = (value: unknown) => value === true || value === 'true';

  const fields: FieldItem[] = [
    {
      kind: 'group',
      title: t('props.confusion.rawSection', { defaultValue: 'Raw data at a threshold' }),
      items: [
        ...labelScoreFields(t),
        {
          kind: 'row',
          items: [
            positiveValueField(t),
            {
              key: 'threshold',
              label: t('props.confusion.threshold', { defaultValue: 'Threshold' }),
              placeholder: '0.5',
              hint: t('props.confusion.thresholdHint', { defaultValue: 'Predicted positive when the score is at or above the threshold.' })
            }
          ]
        }
      ]
    },
    {
      kind: 'group',
      title: t('props.confusion.precomputedSection', { defaultValue: 'Pre-computed cells (take precedence)' }),
      items: [
        {
          kind: 'row',
          items: [
            { key: 'tpField', label: t('props.confusion.tpField', { defaultValue: 'TP field' }), placeholder: 'tp' },
            { key: 'fpField', label: t('props.confusion.fpField', { defaultValue: 'FP field' }), placeholder: 'fp' }
          ]
        },
        {
          kind: 'row',
          items: [
            { key: 'fnField', label: t('props.confusion.fnField', { defaultValue: 'FN field' }), placeholder: 'fn' },
            { key: 'tnField', label: t('props.confusion.tnField', { defaultValue: 'TN field' }), placeholder: 'tn' }
          ]
        },
        {
          kind: 'note',
          tone: 'warn',
          when: precomputed,
          text: t('props.confusion.precomputedNotice', {
            defaultValue: 'Pre-computed cells are set - label, score and threshold are ignored (the first result row counts).'
          })
        }
      ]
    }
  ];

  const interaction: FieldItem[] = [
    {
      kind: 'toggle',
      key: 'allowThresholdChange',
      label: t('props.confusion.adjustableThreshold', { defaultValue: 'Threshold adjustable in the widget (slider)' }),
      checked: sliderOn
    },
    {
      kind: 'row',
      cols: 3,
      items: [
        { key: 'thresholdMin', label: t('props.confusion.sliderMin', { defaultValue: 'Slider minimum' }), placeholder: '0' },
        { key: 'thresholdMax', label: t('props.confusion.sliderMax', { defaultValue: 'Slider maximum' }), placeholder: '1' },
        { key: 'thresholdStep', label: t('props.common.stepSize', { defaultValue: 'Step size' }), placeholder: 'auto' }
      ]
    },
    {
      key: 'stateName',
      label: t('props.confusion.stateName', { defaultValue: 'State name (for ${input.<name>})' }),
      placeholder: t('props.confusion.publishPlaceholder', { defaultValue: 'e.g. cutoff' }),
      hint: t('props.confusion.publishHint', { defaultValue: 'Published as appbuilder-input-changed on every threshold change.' })
    }
  ];

  return (
    <>
      <DataSourceSection
        id="confusion.data"
        {...card}
        datasets={datasets}
        rowLimit
        selectionSource
        labels={{
          sql: t('props.common.sqlQueryParams', { defaultValue: 'SQL query (with ${param.x}/${field} placeholders)' }),
          selectionSource: t('props.common.selectionSourceListenTo', { defaultValue: 'Selection source (listenTo)' }),
          rowLimitPlaceholder: '20000'
        }}
      />
      <SpecSection
        id="confusion.fields"
        defaultOpen
        titleSlot
        icon={<Grid />}
        title={t('props.panel.fieldsMapping', { defaultValue: 'Fields' })}
        items={fields}
        {...card}
        summary={p =>
          precomputed(p)
            ? [p.tpField, p.fpField, p.fnField, p.tnField].join(' / ')
            : joinSet([p.labelField, p.scoreField].filter(Boolean).join(' / '), p.threshold ? `≥ ${p.threshold}` : '')
        }
      />
      <SpecSection
        id="confusion.interaction"
        icon={<MousePointerClick />}
        title={t('props.panel.interactionSection', { defaultValue: 'Interaction' })}
        items={interaction}
        {...card}
        summary={p =>
          sliderOn(p.allowThresholdChange)
            ? joinSet(
                t('props.confusion.summarySlider', { defaultValue: 'Slider {{min}}–{{max}}', min: p.thresholdMin || '0', max: p.thresholdMax || '1' }),
                p.stateName
              )
            : t('props.confusion.summaryFixed', { defaultValue: 'Fixed threshold' })
        }
      />
    </>
  );
};

export default ConfusionProperties;
