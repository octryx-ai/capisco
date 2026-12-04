import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { assistantApi } from './api';
import { useAssistant } from './AssistantState';
import { getAuthHeaders, getBackendUrl } from '../appbuilder/utils/backend';
import { PageHeader } from '../components/ui/Layout';
import { CxEmpty, Notice, SettingsRow, SettingsSection } from '../components/ui/SettingsSection';

type Model = { alias: string; label: string; region: string };
type Rule = { subjectType: 'USER' | 'GROUP'; subjectId: number | null; effect: 'ALLOW' | 'DENY'; models: string[] };
type Configuration = { revision: number; rules: Rule[]; userDefault: string; adminDefault: string; updatedBy?: string; updatedAt?: string };
type ConnectionState = 'DISABLED' | 'NOT_CONFIGURED' | 'UNREACHABLE' | 'READY';
type Capabilities = { enabled?: boolean; ready?: boolean; state?: string; models?: Array<{ alias?: string }>; defaultModel?: string };
const STATES: ConnectionState[] = ['DISABLED', 'NOT_CONFIGURED', 'UNREACHABLE', 'READY'];
async function subjects(path: string) {
  const r = await fetch(`${getBackendUrl()}/api/${path}`, { headers: getAuthHeaders(), credentials: 'include' });
  if (!r.ok) throw new Error('assistant.accessDenied');
  const data = await r.json();
  return Array.isArray(data) ? data : data.content || [];
}

/**
 * The connection the assistant runs over, read-only: the gateway is set by the deployment and this block never shows an
 * address or key. A backend that does not report `state` is shown as unknown.
 */
function ConnectionStatus({ capabilities }: { capabilities: Capabilities | null }) {
  const { t } = useTranslation();
  const raw = capabilities?.state;
  const state: ConnectionState | null = STATES.includes(raw as ConnectionState) ? (raw as ConnectionState) : null;
  const label = state
    ? t(`assistant.state.${state}`, {
        defaultValue: { DISABLED: 'Disabled', NOT_CONFIGURED: 'Not configured', UNREACHABLE: 'Unreachable', READY: 'Ready' }[state]
      })
    : t('assistant.state.UNKNOWN', { defaultValue: 'Unknown' });
  const tone = state === 'READY' ? 'cx-badge cx-badge--ok' : state === 'UNREACHABLE' ? 'cx-badge cx-badge--warn' : 'cx-badge';
  const consequence =
    state === 'DISABLED' || state === 'NOT_CONFIGURED'
      ? t('assistant.hiddenUntilConfigured', { defaultValue: 'The assistant is hidden for users until it is configured.' })
      : state === 'UNREACHABLE'
        ? t('assistant.unreachable', { defaultValue: 'The gateway is configured but did not answer; users cannot chat until it does.' })
        : state === 'READY'
          ? t('assistant.ready', { defaultValue: 'The gateway answers; users with a grant can chat.' })
          : t('assistant.unknown', { defaultValue: 'This backend does not report the connection state yet.' });
  const models = (capabilities?.models || []).map(m => m?.alias).filter(Boolean) as string[];
  return (
    <SettingsSection
      title={t('assistant.connectionTitle', { defaultValue: 'Assistant gateway' })}
      help={t('assistant.connectionHelp', {
        defaultValue:
          'The gateway (LiteLLM, OpenAI-compatible) is configured by the deployment - APP_ASSISTANT_GATEWAY_URL, the key file from the secret store and the approved models - not in this screen.'
      })}
      data-testid="assistant-connection"
    >
      <SettingsRow label={t('assistant.connection', { defaultValue: 'Connection' })} help={consequence}>
        <span className={tone} data-state={state || 'UNKNOWN'}>
          {label}
        </span>
      </SettingsRow>
      {models.length > 0 ? (
        <SettingsRow label={t('assistant.gatewayModels', { defaultValue: 'Models offered by the gateway' })}>
          <span className="cx-chips">
            {models.map(alias => (
              <span key={alias} className="cx-chip">
                {alias}
                {alias === capabilities?.defaultModel ? <span className="cx-muted"> · {t('assistant.default', { defaultValue: 'default' })}</span> : null}
              </span>
            ))}
          </span>
        </SettingsRow>
      ) : null}
    </SettingsSection>
  );
}

export default function AssistantAccessSettings() {
  const { t } = useTranslation(),
    assistant = useAssistant() as ReturnType<typeof useAssistant> & { capabilities?: Capabilities | null };
  const [config, setConfig] = useState<Configuration | null>(null),
    [catalog, setCatalog] = useState<Model[]>([]);
  const [users, setUsers] = useState<any[]>([]),
    [groups, setGroups] = useState<any[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [saved, setSaved] = useState(false),
    [dirty, setDirty] = useState(false);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const [policy, u, g] = await Promise.all([assistantApi('/admin/policy'), subjects('users'), subjects('groups')]);
      setConfig(policy.configuration);
      setCatalog(policy.catalog);
      setUsers(u);
      setGroups(g);
      setDirty(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  // The connection state is read on its own: a failure here must not hide the grants below.
  useEffect(() => {
    let live = true;
    assistantApi('/capabilities')
      .then(c => {
        if (live) setCapabilities(c || null);
      })
      .catch(() => {
        if (live) setCapabilities(null);
      });
    return () => {
      live = false;
    };
  }, []);
  const shownCapabilities = capabilities || assistant?.capabilities || null;
  const edit = (next: Configuration) => {
    setSaved(false);
    setDirty(true);
    setConfig(next);
  };
  const change = (i: number, value: Partial<Rule>) => {
    setSaved(false);
    setDirty(true);
    setConfig(c => (c ? { ...c, rules: c.rules.map((r, n) => (n === i ? { ...r, ...value } : r)) } : c));
  };
  const save = async () => {
    if (!config) return;
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      const result = await assistantApi('/admin/policy', 'PUT', config);
      setConfig(result);
      setSaved(true);
      setDirty(false);
      await assistant.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const revision = config ? `Revision ${config.revision}${config.updatedBy ? ` · ${config.updatedBy} · ${config.updatedAt}` : ''}` : '';
  return (
    <div className="cx-form-page">
      <PageHeader title={t('assistant.management')} description={t('assistant.rulesNotice')} />
      <ConnectionStatus capabilities={shownCapabilities} />
      <Notice tone="info">{t('assistant.approvedRouteNotice')}</Notice>
      {error ? (
        <Notice tone="danger" role="alert">
          {t(`assistant.${error.replace(/^assistant\./, '')}`)}
        </Notice>
      ) : null}
      {saved ? (
        <Notice tone="ok" role="status">
          {t('assistant.savedPermissions')}
        </Notice>
      ) : null}
      {!config && busy ? (
        <p role="status" className="cx-muted" style={{ fontSize: 12 }}>
          {t('assistant.loading')}
        </p>
      ) : null}
      {config ? (
        <>
          <SettingsSection title={t('assistant.defaultsTitle', { defaultValue: 'Default models' })} help={t('assistant.defaultNotice')}>
            {(['userDefault', 'adminDefault'] as const).map(key => (
              <SettingsRow key={key} htmlFor={`assistant-${key}`} label={t(`assistant.${key}`)}>
                <select
                  id={`assistant-${key}`}
                  className="cx-select cx-input--wide"
                  aria-label={t(`assistant.${key}`)}
                  disabled={busy}
                  value={config[key]}
                  onChange={e => edit({ ...config, [key]: e.target.value })}
                >
                  {catalog.map(m => (
                    <option key={m.alias} value={m.alias}>
                      {m.alias} · {m.label}
                    </option>
                  ))}
                </select>
              </SettingsRow>
            ))}
          </SettingsSection>
          <SettingsSection
            title={t('assistant.rulesTitle', { defaultValue: 'Grants' })}
            help={t('assistant.rulesHelp', { defaultValue: 'Who may chat, and with which models. A matching deny wins.' })}
            body="flush"
            actions={
              <button
                type="button"
                className="cx-btn"
                disabled={busy}
                onClick={() => edit({ ...config, rules: [...config.rules, { subjectType: 'USER', subjectId: null, effect: 'ALLOW', models: ['default'] }] })}
              >
                <Plus size={13} aria-hidden="true" />
                {t('assistant.addRule')}
              </button>
            }
            footer={
              <div className="cx-savebar">
                <span className={dirty ? 'cx-savebar__note cx-savebar__note--dirty' : 'cx-savebar__note'}>
                  {dirty ? <i className="cx-savebar__dot" aria-hidden="true" /> : null}
                  {dirty ? t('adminSettings.unsaved', { defaultValue: 'Unsaved changes' }) : revision}
                </span>
                <button type="button" className="cx-btn" disabled={busy} onClick={load}>
                  <RotateCcw size={13} aria-hidden="true" />
                  {t('assistant.retry')}
                </button>
                <button type="button" className="cx-btn cx-btn--primary" disabled={busy} onClick={save}>
                  <Save size={13} aria-hidden="true" />
                  {t('assistant.savePermissions')}
                </button>
              </div>
            }
          >
            {config.rules.length === 0 ? (
              <CxEmpty title={t('assistant.noRules', { defaultValue: 'No grants yet' })}>
                {t('assistant.noRulesHint', { defaultValue: 'Nobody can chat until a user or group is granted a model.' })}
              </CxEmpty>
            ) : null}
            {config.rules.map((rule, i) => {
              const choices = rule.subjectType === 'USER' ? users : groups;
              return (
                <fieldset key={i} disabled={busy} style={{ margin: 0, padding: '10px 16px', border: 0, borderBottom: '1px solid var(--apb-border)' }}>
                  <legend className="sr-only">
                    {t('assistant.subject')} {i + 1}
                  </legend>
                  <div className="cx-field-grid" style={{ gridTemplateColumns: '140px minmax(180px,1fr) 140px auto' }}>
                    <label className="cx-field">
                      <span className="cx-field__label">{t('assistant.subject')}</span>
                      <select
                        className="cx-select"
                        aria-label={`${t('assistant.subject')} ${i + 1}`}
                        value={rule.subjectType}
                        onChange={e => change(i, { subjectType: e.target.value as Rule['subjectType'], subjectId: null })}
                      >
                        <option value="USER">{t('assistant.user')}</option>
                        <option value="GROUP">{t('assistant.group')}</option>
                      </select>
                    </label>
                    <label className="cx-field">
                      <span className="cx-field__label">{t(`assistant.${rule.subjectType === 'USER' ? 'user' : 'group'}`)}</span>
                      <select
                        className="cx-select"
                        aria-label={`${t('assistant.chooseSubject')} ${i + 1}`}
                        value={rule.subjectId || ''}
                        onChange={e => change(i, { subjectId: Number(e.target.value) || null })}
                      >
                        <option value="">{t('assistant.chooseSubject')}</option>
                        {choices.map(s => (
                          <option key={s.id} value={s.id}>
                            {s.username || s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="cx-field">
                      <span className="cx-field__label">
                        {t('assistant.grant')} / {t('assistant.deny')}
                      </span>
                      <select
                        className="cx-select"
                        aria-label={`${t('assistant.grant')} / ${t('assistant.deny')} ${i + 1}`}
                        value={rule.effect}
                        onChange={e => change(i, { effect: e.target.value as Rule['effect'], models: e.target.value === 'DENY' ? [] : rule.models })}
                      >
                        <option value="ALLOW">{t('assistant.grant')}</option>
                        <option value="DENY">{t('assistant.deny')}</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      className="cx-btn cx-btn--icon cx-btn--danger"
                      style={{ alignSelf: 'end' }}
                      title={t('assistant.removeRule')}
                      aria-label={`${t('assistant.removeRule')} ${i + 1}`}
                      onClick={() => edit({ ...config, rules: config.rules.filter((_, n) => n !== i) })}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                  {rule.effect === 'ALLOW' ? (
                    <div className="flex flex-wrap" style={{ gap: '6px 18px', marginTop: 8 }}>
                      {catalog.map(m => (
                        <label key={m.alias} className="flex items-start" style={{ gap: 6, fontSize: 12, color: 'var(--apb-text)' }}>
                          <input
                            type="checkbox"
                            aria-label={`${m.alias} ${i + 1}`}
                            style={{ marginTop: 3 }}
                            checked={rule.models.includes(m.alias)}
                            onChange={e => change(i, { models: e.target.checked ? [...rule.models, m.alias] : rule.models.filter(x => x !== m.alias) })}
                          />
                          <span>
                            <span className="cx-mono">{m.alias}</span> · {m.label}
                            <span className="block cx-muted" style={{ fontSize: 11 }}>
                              {m.region}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  ) : null}
                </fieldset>
              );
            })}
          </SettingsSection>
        </>
      ) : !busy ? (
        <div>
          <button type="button" className="cx-btn" disabled={busy} onClick={load}>
            <RotateCcw size={13} aria-hidden="true" />
            {t('assistant.retry')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
