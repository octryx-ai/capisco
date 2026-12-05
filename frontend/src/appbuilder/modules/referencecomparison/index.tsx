import { BarChart3 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ComponentModule, ComponentRenderProps, WIDGET_TITLE_FIELD } from '../registry';
import { useRecordSource } from '../../hooks/useRecordSource';
import { RecordFrame } from '../RecordFrame';
import { ReferenceComparisonProperties } from './ReferenceComparisonProperties';
import { resolveI18n } from '../../utils/textResolve';
import { RecordSummaryComponent } from '../recordsummary/RecordSummaryComponent';
export function hasReferenceBasis(row: Record<string, unknown> | null, countField: string, minimum: unknown, maximum: unknown = 500): boolean {
  const raw = row?.[countField];
  const count = raw == null || String(raw).trim() === '' ? NaN : Number(raw);
  const threshold = Number(minimum);
  return (
    Number.isInteger(count) &&
    count <= (Number.isInteger(Number(maximum)) && Number(maximum) > 0 ? Number(maximum) : 500) &&
    count >= (Number.isInteger(threshold) && threshold > 0 ? threshold : 5)
  );
}
export function hasComparisonValues(row: Record<string, unknown> | null, raw: unknown): boolean {
  try {
    const fields = typeof raw === 'string' ? JSON.parse(raw || '[]') : raw || [];
    return (
      Array.isArray(fields) &&
      fields.length <= 24 &&
      fields.every(field => typeof field === 'string' && row?.[field] != null && String(row[field]).trim() !== '' && Number.isFinite(Number(row[field])))
    );
  } catch {
    return false;
  }
}
export function ReferenceComparison({ component, editMode }: ComponentRenderProps) {
  const { t } = useTranslation();
  const p = component.properties || {};
  const data = useRecordSource(component, editMode, { current_value: 120, reference_value: 100, reference_count: 8 });
  const valid =
    hasReferenceBasis(data.row, p.countField || 'reference_count', p.minimumCount, p.maximumCount) && hasComparisonValues(data.row, p.requiredValueFields);
  return (
    <RecordFrame title={component.content} loading={data.loading} error={data.error} empty={!data.row} emptyText={data.emptyText} sample={data.sample} compact>
      {valid ? (
        <RecordSummaryComponent
          component={{ ...component, content: '', properties: { ...p, variant: 'strip', density: 'compact', sourceNotice: '' } }}
          editMode={editMode}
        />
      ) : (
        <p role="status">{resolveI18n(p.insufficientText, t) || t('referenceComparison.noComparison')}</p>
      )}
      {/* No notice, no box: an empty sourceNotice drew a blank bar. */}
      {String(p.sourceNotice || '').trim() && <p className="apb-source-notice">{resolveI18n(p.sourceNotice, t)}</p>}
    </RecordFrame>
  );
}
export const ReferenceComparisonModule: ComponentModule = {
  type: 'referencecomparison',
  label: 'Reference comparison',
  category: 'Data',
  sectionedProperties: true,
  contentField: WIDGET_TITLE_FIELD,
  icon: <BarChart3 size={20} />,
  render: p => <ReferenceComparison {...p} />,
  renderProperties: p => <ReferenceComparisonProperties {...p} />,
  createNew: () => ({
    id: `referencecomparison-${Date.now()}`,
    type: 'referencecomparison',
    content: 't:referenceComparison.comparison',
    properties: { queryName: '', countField: 'reference_count', minimumCount: '5', fields: '[]' }
  })
};
