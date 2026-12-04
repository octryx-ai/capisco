import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ComponentRenderProps } from '../registry';

/** A thin line on screen; `break-after: page` in print (any page printed from the browser breaks here too). */
export const PageBreakComponent: React.FC<ComponentRenderProps> = ({ editMode }) => {
  const { t } = useTranslation();
  return (
    <div role="separator" aria-label={t('widget.pagebreak.label', { defaultValue: 'Page break' })}
      style={{ breakAfter: 'page', display: 'flex', alignItems: 'center', gap: 8, color: 'var(--apb-muted, #656c7a)', fontSize: 11, margin: '6px 0' }}>
      <span style={{ flex: 1, borderTop: '1px dashed var(--apb-border, #d9dee6)' }} />
      {editMode && <span>{t('widget.pagebreak.label', { defaultValue: 'Page break' })}</span>}
      <span style={{ flex: 1, borderTop: '1px dashed var(--apb-border, #d9dee6)' }} />
    </div>
  );
};
