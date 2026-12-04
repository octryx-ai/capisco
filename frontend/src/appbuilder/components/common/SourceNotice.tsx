import React from 'react';
import { useTranslation } from 'react-i18next';
export function SourceNotice({ children, presentation }: { children: React.ReactNode; presentation?: string }) {
  const { t } = useTranslation();
  return presentation === 'details' ? (
    <details className="apb-source-details">
      <summary>{t('workbench.sourceDetails', { defaultValue: 'Source and interpretation' })}</summary>
      <p className="apb-source-notice">{children}</p>
    </details>
  ) : (
    <p className="apb-source-notice">{children}</p>
  );
}
