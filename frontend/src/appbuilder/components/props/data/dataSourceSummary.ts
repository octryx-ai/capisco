import type { ContainerComponent } from '../../../types';
import type { TFunc } from '../../../../utils/translateFunction';


/** "Page query: tickets · 500 rows" / "Dataset 3 · own SQL" / "Not configured" for the collapsed header. */
export function dataSourceSummary(component: ContainerComponent, t: TFunc,
  parts: { pageQuery?: boolean; ownQuery?: boolean; selectionSource?: boolean } = {}): string {
  const props = component.properties || {};
  const dataset = String((component as any).dataset || '');
  const out: string[] = [];
  if (parts.pageQuery !== false && props.queryName) {
    out.push(t('props.panel.summaryPageQuery', { defaultValue: 'Page query: {{name}}', name: props.queryName }));
  } else if (parts.ownQuery !== false && (dataset || String(props.query || '').trim())) {
    if (dataset) out.push(t('props.panel.summaryDataset', { defaultValue: 'Dataset {{id}}', id: dataset }));
    if (String(props.query || '').trim()) out.push(t('props.panel.summaryOwnSql', { defaultValue: 'own SQL' }));
  }
  if (props.dataLimit) out.push(t('props.panel.summaryRows', { defaultValue: '{{count}} rows', count: props.dataLimit }));
  if (parts.selectionSource && props.listenTo) out.push(String(props.listenTo));
  return out.join(' · ') || t('props.panel.summaryNotConfigured', { defaultValue: 'Not configured' });
}
