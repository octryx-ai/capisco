import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { RecordProperties, recordSetter } from '../RecordProperties';
import { PropField, PropGroup, PropRow, SegmentedControl, ToggleField } from '../../components/props';

const LAYOUTS = ['grid', 'strip', 'steps', 'rows'] as const;

/** Record summary: the shared record settings plus layout, density and the source notice. */
export function RecordSummaryProperties(p: ComponentPropertiesProps) {
  const { t } = useTranslation();
  const props = p.component.properties || {};
  const set = recordSetter(p);
  const layoutLabel: Record<string, string> = {
    grid: t('editor.columnsLayout', { defaultValue: 'Columns' }),
    strip: t('workbench.summaryStrip', { defaultValue: 'Header strip' }),
    steps: t('recordSummary.steps', { defaultValue: 'Steps' }),
    rows: t('workbench.summaryRows', { defaultValue: 'Label/value rows' })
  };
  const variant = props.variant || 'grid';
  const density = props.density || 'standard';
  const valueSize = props.valueSize === 'sm' || props.valueSize === 'md' || props.valueSize === 'lg' || props.valueSize === 'custom' ? props.valueSize : '';
  const sizeLabel: Record<string, string> = {
    sm: t('props.common.optSmall', { defaultValue: 'Small' }),
    md: t('props.common.optMedium', { defaultValue: 'Medium' }),
    lg: t('props.common.optLarge', { defaultValue: 'Large' }),
    custom: t('props.contentViewTable.custom', { defaultValue: 'Custom' })
  };
  const sizeSummary = valueSize === 'custom' && Number(props.fontSizePx) > 0 ? `${props.fontSizePx} px` : valueSize ? sizeLabel[valueSize] : '';
  return (
    <RecordProperties
      {...p}
      configKey="fields"
      configLabel={t('workbench.summaryFields', { defaultValue: 'Summary fields (JSON: field, label, type, emphasis, scaleMax)' })}
      displaySummary={[
        layoutLabel[variant] || variant,
        density === 'compact' ? t('props.record.densityCompact', { defaultValue: 'Compact' }) : '',
        sizeSummary,
        props.hideEmpty === true ? t('props.record.hidesEmpty', { defaultValue: 'hides empty' }) : ''
      ]
        .filter(Boolean)
        .join(' · ')}
      extras={
        <>
          <ToggleField
            label={t('recordSummary.hideEmpty', { defaultValue: 'Hide empty fields' })}
            checked={props.hideEmpty === true}
            onChange={checked => set('hideEmpty', checked)}
          />
          <PropGroup title={t('props.record.layoutGroup', { defaultValue: 'Layout' })}>
            <PropField label={t('workbench.summaryLayout', { defaultValue: 'Summary layout' })}>
              <select value={variant} onChange={e => set('variant', e.target.value)}>
                {LAYOUTS.map(value => (
                  <option key={value} value={value}>
                    {layoutLabel[value]}
                  </option>
                ))}
              </select>
            </PropField>
            <PropRow>
              <PropField label={t('props.record.minFieldWidth', { defaultValue: 'Minimum field width' })} unit="px">
                <input type="number" min={100} max={400} value={props.minFieldWidth || ''} onChange={e => set('minFieldWidth', e.target.value)} />
              </PropField>
              <PropField label={t('workbench.summaryMaxColumns', { defaultValue: 'Maximum columns (grid)' })}>
                <select value={props.maxColumns || ''} onChange={e => set('maxColumns', e.target.value)}>
                  <option value="">{t('workbench.summaryColumnsAuto', { defaultValue: 'Automatic' })}</option>
                  {[1, 2, 3, 4, 5, 6].map(count => (
                    <option key={count} value={String(count)}>
                      {count}
                    </option>
                  ))}
                </select>
              </PropField>
            </PropRow>
            <SegmentedControl
              label={t('workbench.density', { defaultValue: 'Density' })}
              value={density}
              options={[
                { value: 'standard', label: t('props.record.densityStandard', { defaultValue: 'Standard' }) },
                { value: 'compact', label: t('props.record.densityCompact', { defaultValue: 'Compact' }) }
              ]}
              onChange={value => set('density', value)}
            />
            <SegmentedControl
              label={t('props.common.fontSize', { defaultValue: 'Font size' })}
              value={valueSize}
              options={[
                { value: '', label: t('props.common.auto', { defaultValue: 'Auto' }) },
                { value: 'sm', label: sizeLabel.sm },
                { value: 'md', label: sizeLabel.md },
                { value: 'lg', label: sizeLabel.lg },
                { value: 'custom', label: sizeLabel.custom }
              ]}
              onChange={value => set('valueSize', value)}
            />
            {valueSize === 'custom' && (
              <PropField label={t('profiles.detail.fontSize', { defaultValue: 'Font size (px)' })} unit="px">
                <input type="number" min={10} max={72} placeholder="16" value={props.fontSizePx || ''} onChange={e => set('fontSizePx', e.target.value)} />
              </PropField>
            )}
          </PropGroup>
          <PropGroup title={t('props.record.sourceNoticeGroup', { defaultValue: 'Source notice' })}>
            <PropField label={t('workbench.sourceNotice', { defaultValue: 'Source notice' })}>
              <input value={props.sourceNotice || ''} onChange={e => set('sourceNotice', e.target.value)} />
            </PropField>
            <SegmentedControl
              label={t('workbench.sourceNoticePresentation', { defaultValue: 'Source notice display' })}
              value={props.sourceNoticePresentation || ''}
              options={[
                { value: '', label: t('props.record.noticeVisible', { defaultValue: 'Visible' }) },
                { value: 'details', label: t('props.record.noticeDisclosure', { defaultValue: 'Collapsed' }) }
              ]}
              onChange={value => set('sourceNoticePresentation', value)}
            />
          </PropGroup>
        </>
      }
    />
  );
}
