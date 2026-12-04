import type { TFunction } from 'i18next';

interface TableFilterErrorProps {
  errorFilterSets: string;
  t: TFunction<"translation", undefined>;
}

export function TableFilterError({
  errorFilterSets,
  t,
}: TableFilterErrorProps) {
  return (
    <>
      {/* Error display for filter sets */}
      {errorFilterSets && (
        <div style={{
          padding: '8px 12px',
          backgroundColor: 'color-mix(in srgb, var(--cs-danger) 10%, var(--apb-surface))',
          color: 'color-mix(in srgb, var(--cs-danger) 75%, var(--apb-heading))',
          border: '1px solid color-mix(in srgb, var(--cs-danger) 38%, var(--apb-surface))',
          borderRadius: 'var(--apb-radius-sm)',
          marginBottom: '8px'
        }}>
          <span style={{ fontSize: '12px', color: 'color-mix(in srgb, var(--cs-danger) 75%, var(--apb-heading))' }}>
            {t('table.filterError', { defaultValue: 'Filter error: {{reason}}', reason: errorFilterSets })}
          </span>
        </div>
      )}
    </>
  );
}
