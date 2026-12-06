import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Variable } from 'lucide-react';
import { useAppBuilderStore } from '../../store';
import { parseParamTypes, withParamType, type PageParamType } from '../../utils/pageParamTypes';

/**
 * Page parameters of the URL and their declared types. A text parameter stays a string literal in SQL even when it
 * holds digits only; a number parameter must be a number. Undeclared ones keep the old rule (digits become a number).
 */
const FIELD: React.CSSProperties = { width: '100%', minWidth: 0, marginTop: 4, fontSize: 12 };

export const PageParameterTypes: React.FC<{ values: Array<[string, unknown]> }> = ({ values }) => {
  const { t } = useTranslation();
  const raw = useAppBuilderStore((s: any) => s.settings?.paramTypes);
  const updateSettings = useAppBuilderStore((s: any) => s.updateSettings);
  const [added, setAdded] = useState('');
  const types = parseParamTypes(raw);
  const names = Array.from(new Set([...values.map(([key]) => key), ...Object.keys(types)])).sort();
  const current = new Map(values);
  const choose = (name: string, type: PageParamType | 'auto') => updateSettings({ paramTypes: withParamType(raw, name, type) });
  const declare = () => {
    const name = added.trim();
    if (/^[A-Za-z0-9_-]{1,40}$/.test(name)) choose(name, 'text');
    setAdded('');
  };

  return (
    <div className="ab-cat" data-testid="page-parameter-types">
      <h4 className="ab-cat-head">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <Variable size={11} />
          {t('editor.pageParameters', { defaultValue: 'Page parameters' })}
        </span>
        <span className="ab-cat-count">{names.length}</span>
      </h4>
      {names.map(name => (
        <div key={name} className="ab-data-card">
          <div className="ab-data-card-head">
            <span className="ab-data-name" title={name}>{`\${param.${name}}`}</span>
            {current.has(name) && <span className="ab-data-meta">{String(current.get(name) ?? '')}</span>}
          </div>
          <select
            style={FIELD}
            aria-label={t('editor.pageParameterType', { defaultValue: 'Type of {{name}}', name })}
            value={types[name] || 'auto'}
            onChange={e => choose(name, e.target.value as PageParamType | 'auto')}
          >
            <option value="auto">{t('editor.pageParameterAuto', { defaultValue: 'Auto (digits = number)' })}</option>
            <option value="text">{t('editor.pageParameterText', { defaultValue: 'Text' })}</option>
            <option value="number">{t('editor.pageParameterNumber', { defaultValue: 'Number' })}</option>
          </select>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
        <input
          style={{ ...FIELD, flex: 1, marginTop: 0 }}
          value={added}
          placeholder={t('editor.pageParameterAdd', { defaultValue: 'Parameter name' })}
          aria-label={t('editor.pageParameterAdd', { defaultValue: 'Parameter name' })}
          onChange={e => setAdded(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && declare()}
        />
        <button type="button" className="ab-btn" style={{ fontSize: 12 }} onClick={declare} disabled={!added.trim()}>
          {t('editor.pageParameterDeclare', { defaultValue: 'Declare as text' })}
        </button>
      </div>
    </div>
  );
};
