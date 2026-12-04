import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentPropertiesProps } from '../registry';
import { RecordProperties, recordSetter } from '../RecordProperties';
import { PropField, PropGroup, PropRow } from '../../components/props';

/** Reference comparison: the shared record settings plus the reference basis and its texts. */
export function ReferenceComparisonProperties(p: ComponentPropertiesProps) {
    const { t } = useTranslation();
    const props = p.component.properties || {};
    const set = recordSetter(p);
    const text = (key: string, label: string) => <PropField label={label}>
        <input value={props[key] || ''} onChange={e => set(key, e.target.value)} />
    </PropField>;
    return <RecordProperties {...p} configKey="fields" configLabel={t('workbench.summaryFields')}
        displaySummary={t('props.record.minimumReferences', { defaultValue: 'at least {{count}} references', count: Number(props.minimumCount || 5) })}
        extras={<>
            <PropGroup title={t('props.record.referenceBasis', { defaultValue: 'Reference basis' })}>
                <PropField label={t('referenceComparison.referenceCountField')}>
                    <input value={props.countField || 'reference_count'} onChange={e => set('countField', e.target.value)} />
                </PropField>
                <PropRow>
                    <PropField label={t('referenceComparison.minimumCount')}>
                        <input type="number" min={1} value={props.minimumCount || '5'} onChange={e => set('minimumCount', e.target.value)} />
                    </PropField>
                    {text('maximumCount', t('referenceComparison.maximumCount'))}
                </PropRow>
                {text('requiredValueFields', t('referenceComparison.requiredValueFields'))}
            </PropGroup>
            <PropGroup title={t('props.record.textsGroup', { defaultValue: 'Texts' })}>
                {text('insufficientText', t('referenceComparison.insufficientText'))}
                {text('sourceNotice', t('referenceComparison.sourceNotice'))}
            </PropGroup>
        </>} />;
}
