import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Loader2, Lock, RefreshCw, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { appUrl } from '../../../../basePath';
import type { DatasetSemantics, FieldChange, PrivacyReview, SemanticsColumn } from './semanticsApi';
import { discoverFields, privacyPageHref, saveSemantics } from './semanticsApi';
import { FORMAT_SUGGESTIONS } from './expression';

const TYPES = ['time', 'text', 'number', 'boolean'] as const;
type Filter = 'all' | 'undecided' | 'personal' | 'inactive';

interface Props {
  datasetId: string | number;
  semantics: DatasetSemantics;
  privacy: PrivacyReview | null;
  /** reload semantics + privacy after a change; the builder reloads its fields too */
  onChanged: () => Promise<void> | void;
}

/** The privacy state of one field, read from GET …/semantics/privacy (decided in one place: the privacy page). */
export type PrivacyState =
  { kind: 'personal'; maskType: string } | { kind: 'notPersonal' } | { kind: 'undecided'; suggestion?: string | null } | { kind: 'marked' } | { kind: 'none' };

export const privacyOf = (review: PrivacyReview | null, name: string): PrivacyState => {
  if (!review) return { kind: 'none' };
  const personal = review.personal.find(p => p.name === name);
  if (personal) return { kind: 'personal', maskType: personal.maskType };
  if (review.notPersonal.includes(name)) return { kind: 'notPersonal' };
  if (review.markedOnDataset.includes(name)) return { kind: 'marked' };
  const undecided = review.undecided.find(u => u.name === name);
  if (undecided) return { kind: 'undecided', suggestion: undecided.suggestion };
  return { kind: 'none' };
};

/**
 * "Set up dataset" (ADMIN): take over the fields the database has (discover), then per field label,
 * type, format, active and the default time field. The privacy state of each field is shown as the data management
 * decided it - never changed here; the link opens the privacy decisions page on the dataset's source.
 */
export const DatasetSetup: React.FC<Props> = ({ datasetId, semantics, privacy, onChanged }) => {
  const { t } = useTranslation();
  const [edits, setEdits] = useState<Record<string, FieldChange>>({});
  const [timeColumn, setTimeColumn] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [busy, setBusy] = useState<'discover' | 'save' | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const columns: SemanticsColumn[] = useMemo(
    () =>
      semantics.columns ||
      semantics.fields.map(f => ({
        name: f.name,
        label: f.label,
        dataType: f.dataType,
        type: f.type,
        typeSet: false,
        format: f.format,
        active: true,
        usable: true
      })),
    [semantics]
  );

  const value = <K extends keyof FieldChange>(c: SemanticsColumn, key: K, fallback: FieldChange[K]): FieldChange[K] =>
    edits[c.name] && edits[c.name][key] !== undefined ? edits[c.name][key] : fallback;
  const edit = (name: string, patch: Partial<FieldChange>) => {
    setMessage(null);
    setEdits(all => ({ ...all, [name]: { ...(all[name] || { name }), ...patch, name } }));
  };

  const currentTime = timeColumn ?? semantics.defaultTimeColumn ?? '';
  const timeOptions = columns.filter(c => value(c, 'active', c.active) && (value(c, 'type', c.typeSet ? c.type : '') || c.type) === 'time');
  const dirty = Object.keys(edits).length > 0 || (timeColumn !== null && timeColumn !== (semantics.defaultTimeColumn ?? ''));

  const counts = useMemo(
    () => ({
      undecided: privacy?.undecided.length ?? 0,
      personal: (privacy?.personal.length ?? 0) + (privacy?.markedOnDataset.length ?? 0),
      inactive: columns.filter(c => !c.active).length
    }),
    [privacy, columns]
  );

  const needle = query.trim().toLowerCase();
  const rows = columns.filter(c => {
    if (
      needle &&
      !c.name.toLowerCase().includes(needle) &&
      !String(c.label || '')
        .toLowerCase()
        .includes(needle)
    )
      return false;
    const p = privacyOf(privacy, c.name).kind;
    if (filter === 'undecided') return p === 'undecided';
    if (filter === 'personal') return p === 'personal' || p === 'marked';
    if (filter === 'inactive') return !c.active;
    return true;
  });

  const discover = async () => {
    setBusy('discover');
    setMessage(null);
    try {
      const r = await discoverFields(datasetId);
      await onChanged();
      setMessage({
        tone: 'ok',
        text: r.added.length
          ? t('chartBuilder.semantics.setup.discovered', {
              defaultValue: '{{count}} new fields taken over: {{names}}',
              count: r.added.length,
              names: r.added.join(', ')
            })
          : t('chartBuilder.semantics.setup.discoveredNone', { defaultValue: 'No new fields - the dataset lists every column the database has.' })
      });
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    setBusy('save');
    setMessage(null);
    try {
      await saveSemantics(datasetId, {
        ...(timeColumn !== null ? { defaultTimeColumn: timeColumn } : {}),
        fields: Object.values(edits)
      });
      setEdits({});
      setTimeColumn(null);
      await onChanged();
      setMessage({ tone: 'ok', text: t('chartBuilder.semantics.setup.saved', { defaultValue: 'Saved. Charts see the change right away.' }) });
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  const privacyCell = (c: SemanticsColumn, active: boolean) => {
    if (!active) return <span className="apb-sem-muted">{t('chartBuilder.semantics.privacy.inactive', { defaultValue: 'not used (inactive)' })}</span>;
    const p = privacyOf(privacy, c.name);
    switch (p.kind) {
      case 'personal':
        return (
          <span className="apb-sem-badge" data-tone="personal">
            <Lock size={12} aria-hidden="true" />
            {t('chartBuilder.semantics.privacy.personal', {
              defaultValue: 'Personal · {{mask}}',
              mask: t(`privacy.maskType.${p.maskType}`, { defaultValue: p.maskType })
            })}
          </span>
        );
      case 'marked':
        return (
          <span className="apb-sem-badge" data-tone="personal">
            <Lock size={12} aria-hidden="true" />
            {t('chartBuilder.semantics.privacy.marked', { defaultValue: 'Personal (marked on the dataset)' })}
          </span>
        );
      case 'notPersonal':
        return (
          <span className="apb-sem-badge" data-tone="ok">
            <ShieldCheck size={12} aria-hidden="true" />
            {t('chartBuilder.semantics.privacy.notPersonal', { defaultValue: 'Not personal' })}
          </span>
        );
      case 'undecided':
        return p.suggestion ? (
          <span
            className="apb-sem-badge"
            data-tone="warn"
            title={t('chartBuilder.semantics.privacy.suggestedHint', { defaultValue: 'Until somebody decides, charts only count this field.' })}
          >
            <ShieldQuestion size={12} aria-hidden="true" />
            {t('chartBuilder.semantics.privacy.suggested', {
              defaultValue: 'Undecided · looks like {{mask}} - only counted',
              mask: t(`privacy.maskType.${p.suggestion}`, { defaultValue: p.suggestion })
            })}
          </span>
        ) : (
          <span className="apb-sem-badge" data-tone="neutral">
            <ShieldQuestion size={12} aria-hidden="true" />
            {t('chartBuilder.semantics.privacy.undecided', { defaultValue: 'Undecided' })}
          </span>
        );
      default:
        return <span className="apb-sem-muted">—</span>;
    }
  };

  const filters: Array<{ id: Filter; label: string }> = [
    { id: 'all', label: t('chartBuilder.semantics.setup.filterAll', { defaultValue: 'All ({{count}})', count: columns.length }) },
    { id: 'undecided', label: t('chartBuilder.semantics.setup.filterUndecided', { defaultValue: 'Undecided ({{count}})', count: counts.undecided }) },
    { id: 'personal', label: t('chartBuilder.semantics.setup.filterPersonal', { defaultValue: 'Personal ({{count}})', count: counts.personal }) },
    { id: 'inactive', label: t('chartBuilder.semantics.setup.filterInactive', { defaultValue: 'Inactive ({{count}})', count: counts.inactive }) }
  ];

  return (
    <div className="apb-sem-setup">
      <div className="apb-sem-setup__bar">
        <button
          type="button"
          className="apb-sem-btn"
          onClick={discover}
          disabled={busy !== null || dirty}
          title={
            dirty
              ? t('chartBuilder.semantics.setup.discoverDirty', { defaultValue: 'Save or discard your changes first.' })
              : t('chartBuilder.semantics.setup.discoverHint', {
                  defaultValue: 'Reads the columns from the database and adds the ones the dataset does not list yet'
                })
          }
        >
          {busy === 'discover' ? <Loader2 size={14} className="apb-sem-spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
          {t('chartBuilder.semantics.setup.discover', { defaultValue: 'Discover fields' })}
        </button>
        <label className="apb-sem-inline">
          <span>{t('chartBuilder.semantics.setup.defaultTime', { defaultValue: 'Default time field' })}</span>
          <select
            value={currentTime}
            onChange={e => {
              setMessage(null);
              setTimeColumn(e.target.value);
            }}
          >
            <option value="">{t('chartBuilder.semantics.setup.noTime', { defaultValue: '— none —' })}</option>
            {timeOptions.map(c => (
              <option key={c.name} value={c.name}>
                {value(c, 'label', c.label || '') || c.name}
              </option>
            ))}
            {currentTime && !timeOptions.some(c => c.name === currentTime) && <option value={currentTime}>{currentTime}</option>}
          </select>
        </label>
        <span className="apb-sem-spacer" />
        <a className="apb-sem-link" href={appUrl(privacyPageHref(privacy))} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={13} aria-hidden="true" /> {t('chartBuilder.semantics.setup.privacyLink', { defaultValue: 'Privacy decisions' })}
        </a>
      </div>
      <p className="apb-sem-muted">
        {t('chartBuilder.semantics.setup.privacyNote', {
          defaultValue:
            'Whether a field is personal is decided on the privacy page, for every use of the source column - not here. Personal and undecided personal-looking fields are only counted in charts.'
        })}
      </p>

      <div className="apb-sem-row apb-sem-row--wrap">
        <input
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          className="apb-sem-search"
          placeholder={t('chartBuilder.fields.search', { defaultValue: 'Search field' })}
          aria-label={t('chartBuilder.fields.search', { defaultValue: 'Search field' })}
        />
        <div className="apb-sem-chips" role="group" aria-label={t('chartBuilder.semantics.setup.filter', { defaultValue: 'Show' })}>
          {filters.map(f => (
            <button key={f.id} type="button" className="apb-sem-chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="apb-sem-tablewrap">
        <table className="apb-sem-table">
          <caption className="apb-sem-sr">{t('chartBuilder.semantics.setup.caption', { defaultValue: 'Fields of the dataset' })}</caption>
          <colgroup>
            <col style={{ width: '24%' }} />
            <col style={{ width: '20%' }} />
            <col style={{ width: '172px' }} />
            <col style={{ width: '128px' }} />
            <col style={{ width: '64px' }} />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th scope="col">{t('chartBuilder.semantics.setup.field', { defaultValue: 'Field' })}</th>
              <th scope="col">{t('chartBuilder.semantics.setup.label', { defaultValue: 'Label' })}</th>
              <th scope="col">{t('chartBuilder.semantics.setup.type', { defaultValue: 'Type' })}</th>
              <th scope="col">{t('chartBuilder.semantics.setup.format', { defaultValue: 'Format' })}</th>
              <th scope="col">{t('chartBuilder.semantics.setup.active', { defaultValue: 'Active' })}</th>
              <th scope="col">{t('chartBuilder.semantics.setup.privacy', { defaultValue: 'Privacy' })}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(c => {
              const active = !!value(c, 'active', c.active);
              const typeValue = value(c, 'type', c.typeSet ? c.type : '') || '';
              const changed = !!edits[c.name];
              return (
                <tr key={c.name} data-active={active ? 'true' : 'false'} data-changed={changed ? 'true' : 'false'}>
                  <th scope="row">
                    <code>{c.name}</code>
                    {c.name === currentTime && (
                      <span className="apb-sem-tag apb-sem-tag--block">{t('chartBuilder.semantics.setup.timeTag', { defaultValue: 'default time' })}</span>
                    )}
                    {c.dataType && <small className="apb-sem-muted">{c.dataType}</small>}
                    {!c.usable && (
                      <small className="apb-sem-problem">{t('chartBuilder.semantics.setup.unusable', { defaultValue: 'name not usable in charts' })}</small>
                    )}
                  </th>
                  <td>
                    <input
                      type="text"
                      value={value(c, 'label', c.label || '') || ''}
                      placeholder={c.name}
                      aria-label={t('chartBuilder.semantics.setup.labelOf', { defaultValue: 'Label of {{name}}', name: c.name })}
                      onChange={e => edit(c.name, { label: e.target.value })}
                    />
                  </td>
                  <td>
                    <select
                      value={typeValue}
                      aria-label={t('chartBuilder.semantics.setup.typeOf', { defaultValue: 'Type of {{name}}', name: c.name })}
                      onChange={e => edit(c.name, { type: e.target.value })}
                    >
                      <option value="">
                        {c.typeSet
                          ? t('chartBuilder.semantics.setup.typeAutoDb', { defaultValue: 'automatic (from the database type)' })
                          : t('chartBuilder.semantics.setup.typeAuto', {
                              defaultValue: 'automatic ({{type}})',
                              type: t(`chartBuilder.semantics.type.${c.type}`, { defaultValue: c.type })
                            })}
                      </option>
                      {TYPES.map(x => (
                        <option key={x} value={x}>
                          {t(`chartBuilder.semantics.type.${x}`, { defaultValue: x })}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input
                      type="text"
                      className="apb-sem-mono"
                      list="apb-sem-field-formats"
                      value={value(c, 'format', c.format || '') || ''}
                      aria-label={t('chartBuilder.semantics.setup.formatOf', { defaultValue: 'Format of {{name}}', name: c.name })}
                      onChange={e => edit(c.name, { format: e.target.value })}
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={active}
                      aria-label={t('chartBuilder.semantics.setup.activeOf', { defaultValue: '{{name}} usable in charts', name: c.name })}
                      onChange={e => edit(c.name, { active: e.target.checked })}
                    />
                  </td>
                  <td>{privacyCell(c, active && c.active)}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="apb-sem-muted">
                  {columns.length
                    ? t('chartBuilder.fields.none', { defaultValue: 'No field matches.' })
                    : t('chartBuilder.semantics.setup.empty', { defaultValue: 'The dataset lists no fields yet - discover them from the database.' })}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <datalist id="apb-sem-field-formats">
          {FORMAT_SUGGESTIONS.concat(['date', 'datetime', 'month']).map(f => (
            <option key={f} value={f} />
          ))}
        </datalist>
      </div>

      <div className="apb-sem-actions">
        {message && (
          <p className={message.tone === 'ok' ? 'apb-sem-okline' : 'apb-sem-problem'} role={message.tone === 'ok' ? 'status' : 'alert'}>
            {message.text}
          </p>
        )}
        <span className="apb-sem-spacer" />
        <button
          type="button"
          className="apb-sem-btn"
          onClick={() => {
            setEdits({});
            setTimeColumn(null);
            setMessage(null);
          }}
          disabled={!dirty || busy !== null}
        >
          {t('chartBuilder.semantics.setup.discard', { defaultValue: 'Discard changes' })}
        </button>
        <button type="button" className="apb-sem-btn apb-sem-btn--primary" onClick={save} disabled={!dirty || busy !== null}>
          {busy === 'save' && <Loader2 size={14} className="apb-sem-spin" aria-hidden="true" />}
          {t('chartBuilder.semantics.setup.save', { defaultValue: 'Save fields' })}
        </button>
      </div>
    </div>
  );
};

export default DatasetSetup;
