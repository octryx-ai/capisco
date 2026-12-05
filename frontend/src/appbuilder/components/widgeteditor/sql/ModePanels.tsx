import React from 'react';
import { useTranslation } from 'react-i18next';
import { Code2, Undo2, Wand2 } from 'lucide-react';
import type { DroppedPart } from '../model/toSql';
import type { TFunc } from '../../../../utils/translateFunction';


export const droppedText = (t: TFunc, part: DroppedPart): string => {
  switch (part) {
    case 'topN':
      return t('widgetEditor.dropped.topN', { defaultValue: 'only the largest (top N)' });
    case 'comparison':
      return t('widgetEditor.dropped.comparison', { defaultValue: 'the comparison with an earlier period' });
    case 'band':
      return t('widgetEditor.dropped.band', { defaultValue: 'the usual band' });
    case 'fill':
      return t('widgetEditor.dropped.fill', { defaultValue: 'filling gaps' });
    case 'rolling':
      return t('widgetEditor.dropped.rolling', { defaultValue: 'rolling values' });
    case 'drill':
      return t('widgetEditor.dropped.drill', { defaultValue: 'showing the rows behind a point' });
    case 'crossFilter':
      return t('widgetEditor.dropped.crossFilter', { defaultValue: 'being filtered by the other tiles' });
  }
  return part;
};

/**
 * SQL tab of a tile built from fields (administrators): continue in SQL, starting from the SQL the server builds.
 * Says beforehand what does not come along and that there is no way back.
 */
export const ToSqlPanel: React.FC<{ dropped: DroppedPart[]; fixed: string[]; ready: boolean; busy: boolean; error?: string | null; onConvert: () => void }> = ({
  dropped,
  fixed,
  ready,
  busy,
  error,
  onConvert
}) => {
  const { t } = useTranslation();
  return (
    <div className="apb-we-note">
      <p>
        <strong>{t('widgetEditor.toSql.title', { defaultValue: 'Continue in SQL' })}</strong>
      </p>
      <p>
        {t('widgetEditor.toSql.intro', {
          defaultValue: 'Capisco writes the SQL of this tile for you as a starting point. From then on the tile reads hand-written SQL.'
        })}
      </p>
      <p>
        {t('widgetEditor.toSql.noWayBack', {
          defaultValue: 'There is no way back: hand-written SQL cannot be turned into fields again. Until you apply, "Back to fields" undoes it.'
        })}
      </p>
      {dropped.length > 0 && (
        <p>{t('widgetEditor.toSql.dropped', { defaultValue: 'Not taken along: {{parts}}.', parts: dropped.map(d => droppedText(t, d)).join(', ') })}</p>
      )}
      {fixed.length > 0 && (
        <p>
          {t('widgetEditor.toSql.fixed', { defaultValue: "Linked page filters ({{filters}}) become today's values in the SQL.", filters: fixed.join(', ') })}
        </p>
      )}
      {error && (
        <p className="apb-cb-error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="apb-cb-btn" onClick={onConvert} disabled={!ready || busy} style={{ alignSelf: 'flex-start' }}>
        <Code2 size={14} aria-hidden="true" />{' '}
        {busy
          ? t('chartBuilder.sql.loading', { defaultValue: 'Building…' })
          : t('widgetEditor.toSql.button', { defaultValue: 'Write the SQL and continue in SQL' })}
      </button>
      {!ready && <p className="apb-cb-muted">{t('widgetEditor.toSql.notReady', { defaultValue: 'Choose what the tile shows first.' })}</p>}
    </div>
  );
};

/** Fields tab of a tile on hand-written SQL: no way back - but a new start with fields, the SQL query stays. */
export const SqlLockedPanel: React.FC<{ converting: boolean; onBack: () => void; onRebuild: () => void; canEdit: boolean }> = ({
  converting,
  onBack,
  onRebuild,
  canEdit
}) => {
  const { t } = useTranslation();
  return (
    <div className="apb-we-note">
      {converting ? (
        <>
          <p>{t('widgetEditor.locked.converting', { defaultValue: 'You are switching this tile to SQL. Nothing is saved until "Apply".' })}</p>
          <button type="button" className="apb-cb-btn" onClick={onBack} style={{ alignSelf: 'flex-start' }}>
            <Undo2 size={14} aria-hidden="true" /> {t('widgetEditor.locked.back', { defaultValue: 'Back to fields (drops the SQL)' })}
          </button>
        </>
      ) : (
        <>
          <p>
            {canEdit
              ? t('widgetEditor.locked.sql', { defaultValue: 'This tile reads hand-written SQL (tab SQL). SQL cannot be turned back into fields.' })
              : t('widgetEditor.locked.sqlViewer', { defaultValue: 'This tile reads a query written by an administrator. It cannot be shown as fields.' })}
          </p>
          <p>
            {t('widgetEditor.locked.rebuildHint', {
              defaultValue: 'You can build the tile anew from fields. The SQL query stays on the page unchanged - other tiles may read it.'
            })}
          </p>
          <button type="button" className="apb-cb-btn" onClick={onRebuild} style={{ alignSelf: 'flex-start' }}>
            <Wand2 size={14} aria-hidden="true" /> {t('widgetEditor.locked.rebuild', { defaultValue: 'Build anew from fields' })}
          </button>
        </>
      )}
    </div>
  );
};

/** A provider, Cypher or derived query, or a name the page does not have: shown, edited in the page's queries. */
export const OtherSourcePanel: React.FC<{ what: 'provider' | 'cypher' | 'derived' | 'missing'; name: string; onRebuild: () => void }> = ({
  what,
  name,
  onRebuild
}) => {
  const { t } = useTranslation();
  const text =
    what === 'provider'
      ? t('widgetEditor.other.provider', { defaultValue: 'This tile reads a data provider of the server.' })
      : what === 'derived'
        ? t('widgetEditor.other.derived', { defaultValue: 'This tile reads a view of another query of the page.' })
        : what === 'cypher'
          ? t('widgetEditor.other.cypher', { defaultValue: 'This tile reads a graph query.' })
          : t('widgetEditor.other.missing', { defaultValue: 'This tile names the query "{{name}}", which the page does not have.', name });
  return (
    <div className="apb-we-note">
      <p>{text}</p>
      {what !== 'missing' && <p>{t('widgetEditor.other.where', { defaultValue: 'It is set up in the page settings under "Page queries".' })}</p>}
      <button type="button" className="apb-cb-btn" onClick={onRebuild} style={{ alignSelf: 'flex-start' }}>
        <Wand2 size={14} aria-hidden="true" /> {t('widgetEditor.locked.rebuild', { defaultValue: 'Build anew from fields' })}
      </button>
    </div>
  );
};
