import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Sparkles } from 'lucide-react';
import type { ComposeLayoutResult, GenerateProposeResponse } from '../../../services/generateDashboardService';
import type { Container } from '../../../types';
import { resolveI18n } from '../../../utils/textResolve';
import { ReadOnlyWidgetSummary } from './ReadOnlyWidgetSummary';

interface GenerateLayoutPreviewProps {
  proposal: GenerateProposeResponse | null;
  composed: ComposeLayoutResult | null;
  hasBlockingErrors: boolean;
}

/** Right column: read-only preview of the composed layout, section by section. */
export const GenerateLayoutPreview: React.FC<GenerateLayoutPreviewProps> = ({
  proposal,
  composed,
  hasBlockingErrors,
}) => {
  const { t } = useTranslation();

  const previewContainers: Container[] = useMemo(() => {
    const raw = composed?.layout?.containers;
    return Array.isArray(raw) ? raw : [];
  }, [composed]);

  const previewQueriesByName = useMemo(() => {
    const map = new Map<string, Record<string, any>>();
    const raw = composed?.layout?.queries;
    if (Array.isArray(raw)) {
      raw.forEach((q) => {
        if (q?.name) map.set(String(q.name), q);
      });
    }
    return map;
  }, [composed]);

  return (
    <div className="ab-gen-preview">
      <div className="ab-gen-sec-head">
        <span>
          {proposal?.title
            ? `${t('generate.previewHeading', { defaultValue: 'Preview' })} · ${proposal.title}`
            : t('generate.previewHeading', { defaultValue: 'Preview' })}
        </span>
        {proposal?.status === 'ready' && !hasBlockingErrors && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--cs-ok)' }}>
            <CheckCircle2 size={12} />
            <span>{t('generate.statusReady', { defaultValue: 'Ready' })}</span>
          </span>
        )}
      </div>

      {!proposal || !composed?.layout || previewContainers.length === 0 ? (
        <div className="ab-gen-empty-preview">
          <Sparkles size={22} />
          <div>
            {proposal?.status === 'unsupported'
              ? t('generate.unsupportedPreview', {
                  defaultValue: 'No matching dataset or layout could be generated for this description.',
                })
              : t('generate.emptyPreview', {
                  defaultValue: 'The proposed read-only layout preview will appear here.',
                })}
          </div>
        </div>
      ) : (
        <div className="ab-gen-canvas-sheet" data-testid="generate-layout-preview">
          {previewContainers.map((container, idx) => {
            const colCount =
              container.layoutType === 'columns'
                ? Math.max(1, Math.min(4, container.columnCount || 2))
                : 1;
            const sectionTitle =
              resolveI18n(container.disclosureTitle, t) ||
              t('editor.sectionNumber', { defaultValue: 'Section {{n}}', n: idx + 1 });
            return (
              <section key={`${container.id || 'sec'}-${idx}`} className="ab-gen-preview-section">
                <div className="ab-gen-preview-sec-title">
                  <span>{sectionTitle}</span>
                  <span className="ab-gen-timings">
                    {(container.components || []).length}{' '}
                    {t('generate.widgetsLabel', { defaultValue: 'widgets' })}
                  </span>
                </div>
                <div
                  className="ab-gen-preview-grid"
                  style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
                >
                  {(container.components || []).map((comp, cIdx) => {
                    const title =
                      resolveI18n(comp.properties?.title || comp.content, t) || comp.type;
                    return (
                      <div key={`${comp.id || comp.type}-${cIdx}`} className="ab-gen-preview-widget">
                        <div className="ab-gen-preview-widget-head">
                          <span>{title}</span>
                          <span className="ab-gen-timings">{comp.type}</span>
                        </div>
                        <div className="ab-gen-preview-widget-body">
                          <ReadOnlyWidgetSummary component={comp} queriesByName={previewQueriesByName} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
