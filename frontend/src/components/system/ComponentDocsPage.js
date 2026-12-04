import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, X } from 'lucide-react';
import { getAllComponentModules } from '../../appbuilder/modules/registry';

/** The reference lists components and options from the editor registry and their createNew defaults. Component comments provide usage guidance. */
const ComponentDocsPage = () => {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(null);

  const module = useMemo(() => {
    try {
      return getAllComponentModules();
    } catch (e) {
      return [];
    }
  }, []);

  const isFiltered = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s) return module;
    return module.filter((m) =>
      String(m.type).toLowerCase().includes(s)
      || String(m.label).toLowerCase().includes(s)
      || String(m.category).toLowerCase().includes(s));
  }, [module, search]);

  const byCategory = useMemo(() => {
    const k = {};
    isFiltered.forEach((m) => {
      const kat = m.category || 'other';
      (k[kat] = k[kat] || []).push(m);
    });
    Object.values(k).forEach((list) => list.sort((a, b) => String(a.label).localeCompare(String(b.label))));
    return k;
  }, [isFiltered]);

  /** A component's options including their default values - from createNew(). */
  const options = (m) => {
    try {
      const template = m.createNew ? m.createNew() : {};
      const props = template.properties || {};
      return Object.entries(props).map(([entryKey, value]) => ({
        entryKey,
        kindName: Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value,
        standard: typeof value === 'object' ? JSON.stringify(value) : String(value)
      }));
    } catch (e) {
      return [];
    }
  };

  const events = (m) => (m.availableEvents || []).map((e) => e.name || e.id || String(e));

  return (
    <div className="p-6">
      <div className="mb-4">
        <h1 className="text-2xl font-semibold">
          {t('componentReference.title', { defaultValue: 'Component reference' })}
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          {t('componentReference.subtitle', {
            defaultValue: 'Every component available on a page, with its options and defaults.' })}
          <span className="ml-1 text-gray-500">
            {t('componentReference.generated', {
              defaultValue: 'Read straight from the component registry - it cannot go out of date.' })}
          </span>
        </p>
      </div>

      <div className="relative mb-6 max-w-md">
        <Search size={15} className="absolute left-3 top-2.5 text-gray-400" />
        <input value={search} onChange={(e) => setSearch(e.target.value)}
               placeholder={t('componentReference.search', { defaultValue: 'Search components...' })}
               className="input w-full pl-9 pr-8" />
        {search && (
          <button onClick={() => setSearch('')} className="absolute right-2 top-2.5 text-gray-400">
            <X size={15} />
          </button>
        )}
      </div>

      <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
        {isFiltered.length} {t('componentReference.of', { defaultValue: 'of' })} {module.length}{' '}
        {t('componentReference.components', { defaultValue: 'components' })}
      </p>

      {Object.keys(byCategory).sort().map((category) => (
        <div key={category} className="mb-6">
          <h2 className="text-sm font-medium text-gray-700 mb-2 uppercase tracking-wide">
            {category}
          </h2>
          <div className="border border-gray-200 rounded-md overflow-hidden">
            {byCategory[category].map((m) => {
              const isOpen = open === m.type;
              const opt = isOpen ? options(m) : [];
              const ev = isOpen ? events(m) : [];
              return (
                <div key={m.type} className="border-t border-gray-100 first:border-t-0">
                  <button onClick={() => setOpen(isOpen ? null : m.type)}
                          className="w-full flex items-center gap-3 p-3 text-left hover:bg-gray-50">
                    <span className="text-gray-400 w-5 flex-shrink-0">{m.icon}</span>
                    <span className="font-medium text-sm">{m.label}</span>
                    <code className="text-xs text-gray-500 dark:text-gray-400 font-mono">{m.type}</code>
                    <span className="ml-auto text-xs text-gray-500">
                      {isOpen ? '−' : '+'}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-3 pb-4 bg-gray-50">
                      <div className="text-xs font-medium text-gray-700 mt-2 mb-1">
                        {t('componentReference.options', { defaultValue: 'Options' })}
                        <span className="ml-1 font-normal text-gray-500">
                          {t('componentReference.optionsHint', { defaultValue: 'key, type and default' })}
                        </span>
                      </div>
                      {opt.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead className="text-gray-500 dark:text-gray-400">
                              <tr>
                                <th className="text-left py-1 pr-4">{t('componentReference.key', { defaultValue: 'Key' })}</th>
                                <th className="text-left py-1 pr-4">{t('componentReference.type', { defaultValue: 'Type' })}</th>
                                <th className="text-left py-1">{t('componentReference.default', { defaultValue: 'Default' })}</th>
                              </tr>
                            </thead>
                            <tbody>
                              {opt.map((o) => (
                                <tr key={o.entryKey} className="border-t border-gray-200">
                                  <td className="py-1 pr-4 font-mono text-gray-800">{o.entryKey}</td>
                                  <td className="py-1 pr-4 text-gray-500 dark:text-gray-400">{o.kindName}</td>
                                  <td className="py-1 font-mono text-gray-600 max-w-md truncate"
                                      title={o.standard}>{o.standard}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {t('componentReference.noOptions', { defaultValue: 'No configurable options' })}
                        </p>
                      )}

                      {ev.length > 0 && (
                        <>
                          <div className="text-xs font-medium text-gray-700 mt-3 mb-1">
                            {t('componentReference.events', { defaultValue: 'Events' })}
                            <span className="ml-1 font-normal text-gray-500">
                              {t('componentReference.eventsHint', { defaultValue: 'can start a workflow' })}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {ev.map((e) => (
                              <code key={e} className="px-2 py-0.5 bg-white border border-gray-200 rounded text-xs">
                                {e}
                              </code>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {module.length === 0 && (
        <div className="p-6 text-center text-gray-500 dark:text-gray-400 text-sm border border-gray-200 rounded-md">
          {t('componentReference.none', { defaultValue: 'No components registered' })}
        </div>
      )}
    </div>
  );
};

export default ComponentDocsPage;
