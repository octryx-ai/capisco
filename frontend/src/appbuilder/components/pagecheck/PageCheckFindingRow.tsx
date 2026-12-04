import React from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Info } from 'lucide-react';
import type { Finding } from '../../utils/pageCheckStatic';
import { findingText } from '../../utils/findingText';
import { STATIC_FINDING_TEXTS } from './staticFindingTexts';

/** One finding of the static check. */
export const PageCheckFindingRow: React.FC<{ finding: Finding }> = ({ finding }) => {
  const { t } = useTranslation();
  const error = finding.severity === 'error';
  return (
    <div className={error
      ? 'flex gap-2 rounded bg-red-50 p-2 text-[11px] leading-snug text-red-800'
      : 'flex gap-2 rounded bg-amber-50 p-2 text-[11px] leading-snug text-amber-900'}>
      {error
        ? <AlertTriangle size={14} className="mt-px shrink-0" />
        : <Info size={14} className="mt-px shrink-0" />}
      <span>
        {findingText(t, finding, STATIC_FINDING_TEXTS[finding.text] ?? finding.text)}
      </span>
    </div>
  );
};
