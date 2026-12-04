/**
 * Notice: the tile should filter server-side but is not doing so for this run. Why it exists: server-side
 * filtering is the difference between "filtered over everything" and "filtered over the loaded rows".
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';

export interface ServerFilterNoticeProps {
  /** Why server-side was not possible. */
  reason: 'translation' | 'multiSource' | 'rejected';
  /** Columns whose filter could not be translated. */
  openColumns: string[];
}

/**
 * Fixed warning tones, because the notice IS a limitation and has to stay
 * recognisable as one in both themes. Whoever sets the background sets the text
 * colour - here explicitly in both cases (house rule).
 */
// Information tone from the theme tokens: readable in light and dark without a mode switch.
const TONE = {
  background: 'var(--cs-accent-soft)',
  text: 'color-mix(in srgb, var(--cs-accent) 70%, var(--apb-heading))',
  border: 'color-mix(in srgb, var(--cs-accent) 38%, var(--apb-surface))'
};

export const ServerFilterNotice: React.FC<ServerFilterNoticeProps> = ({ reason, openColumns }) => {
  const { t } = useTranslation();
  const toneStyle = TONE;

  const text =
    reason === 'translation'
      ? t('table.serverFilterUntranslated', {
          defaultValue: 'Filtering on {{columns}} cannot be handed to the server — this table filters the loaded rows only.',
          columns: openColumns.join(', ')
        })
      : reason === 'multiSource'
        ? t('table.serverFilterMultiSource', {
            defaultValue:
              'This dataset combines several data sources; their results are merged afterwards. Server-side filtering is not possible — this table filters the loaded rows only.'
          })
        : t('table.serverFilterRejected', {
            defaultValue: 'The server did not accept the filtered query — this table filters the loaded rows only.'
          });

  return (
    <div
      role="status"
      data-testid="server-filter-notice"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '6px 12px',
        fontSize: '12px',
        backgroundColor: toneStyle.background,
        color: toneStyle.text,
        borderLeft: `1px solid var(--apb-border)`,
        borderRight: `1px solid var(--apb-border)`,
        borderBottom: `1px solid ${toneStyle.border}`
      }}
    >
      <Info size={14} style={{ flexShrink: 0 }} aria-hidden="true" />
      <span style={{ flex: 1, minWidth: 0 }}>{text}</span>
    </div>
  );
};

export default ServerFilterNotice;
