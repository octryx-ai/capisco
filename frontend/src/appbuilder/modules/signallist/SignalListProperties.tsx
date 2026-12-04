import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { RecordProperties, recordSetter } from '../RecordProperties';
import { PropField, SegmentedControl } from '../../components/props';

/** Indicator list: the shared record settings plus tone, visible count and source placement. */
export function SignalListProperties(p: ComponentPropertiesProps) {
    const { t } = useTranslation();
    const props = p.component.properties || {};
    const set = recordSetter(p);
    const tones: Record<string, string> = {
        neutral: t('props.record.toneNeutral', { defaultValue: 'Neutral' }),
        concern: t('props.record.toneConcern', { defaultValue: 'Warning' }),
        support: t('props.record.toneSupport', { defaultValue: 'Positive' })
    };
    const tone = props.tone || 'neutral';
    const maxVisible = Number(props.maxVisible || 0);
    return <RecordProperties {...p} configKey="signals" configLabel={t('workbench.signals', { defaultValue: 'Indicators' })}
        displaySummary={[tones[tone] || tone, maxVisible > 0
            ? t('props.record.firstVisible', { defaultValue: 'first {{count}} visible', count: maxVisible })
            : t('props.record.allVisible', { defaultValue: 'all visible' })].join(' · ')}
        extras={<>
            <SegmentedControl label={t('workbench.signalTone', { defaultValue: 'Display tone' })} value={tone}
                options={Object.entries(tones).map(([value, label]) => ({ value, label }))}
                onChange={value => set('tone', value)} />
            <PropField label={t('props.record.maxVisible', { defaultValue: 'Visible entries before expanding' })}
                hint={t('props.record.maxVisibleHint', { defaultValue: '0 shows all entries.' })}>
                <input type="number" min={0} max={100} value={props.maxVisible || 0} onChange={e => set('maxVisible', Number(e.target.value))} />
            </PropField>
            <SegmentedControl label={t('workbench.sourcePlacement', { defaultValue: 'Source label placement' })} value={props.sourcePlacement || 'row'}
                options={[{ value: 'row', label: t('props.record.perHint', { defaultValue: 'Per entry' }) },
                    { value: 'footer', label: t('props.record.footer', { defaultValue: 'Footer' }) }]}
                onChange={value => set('sourcePlacement', value)} />
        </>} />;
}
