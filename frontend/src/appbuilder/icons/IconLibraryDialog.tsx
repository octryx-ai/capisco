import React, { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2, Upload, X as XIcon } from 'lucide-react';
import { DialogShell } from '../../components/ui';
import { BUILTIN_ICON_KEYS, IconSet, builtinIconInfo, builtinIconUrl } from './builtinIcons';
import { ICON_KEY, UploadedIcon, deleteIcon, loadIconLibrary, saveIcon, uploadedIcons, useIconLibraryVersion } from './iconLibrary';

/**
 * The icon library page (Reference lists -> Icon library): every key a page can name, built-in and uploaded, with
 * upload, replace and remove for administrators. An upload under a built-in key replaces that picture everywhere and
 * removing it brings the built-in one back.
 */
export const IconLibraryDialog: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { t } = useTranslation();
  const titleId = useId();
  useIconLibraryVersion();
  const [key, setKey] = useState('');
  const [label, setLabel] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [filter, setFilter] = useState('');
  const [set, setSet] = useState<IconSet>('line');
  useEffect(() => {
    if (open) void loadIconLibrary();
  }, [open]);

  const uploads = uploadedIcons();
  const byKey = useMemo(() => new Map(uploads.map(u => [u.key, u] as const)), [uploads]);
  const normalisedKey = key.trim().toLowerCase();
  const keyValid = ICON_KEY.test(normalisedKey);
  const match = (k: string, text = '') => !filter.trim() || (k + ' ' + text).toLowerCase().includes(filter.trim().toLowerCase());

  const upload = async () => {
    if (!file || !keyValid) return;
    setBusy(true);
    setMessage(null);
    try {
      await saveIcon(normalisedKey, label.trim(), file);
      await loadIconLibrary();
      setMessage({ tone: 'ok', text: t('iconLibrary.saved', { defaultValue: 'Icon "{{key}}" saved.', key: normalisedKey }) });
      setKey('');
      setLabel('');
      setFile(null);
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  const remove = async (icon: UploadedIcon) => {
    if (!window.confirm(t('iconLibrary.confirmDelete', { defaultValue: 'Remove the uploaded icon "{{key}}"?', key: icon.key }))) return;
    setBusy(true);
    try {
      await deleteIcon(icon.key);
      await loadIconLibrary();
      setMessage({ tone: 'ok', text: t('iconLibrary.deleted', { defaultValue: 'Icon "{{key}}" removed.', key: icon.key }) });
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const tile = (k: string, url: string | null, caption: string, extra?: React.ReactNode, uploaded = false) => (
    <li
      key={k}
      className="flex flex-col items-center gap-1 p-2 rounded-md border border-gray-200 dark:border-gray-700"
      style={{ width: 112 }}
      data-icon-key={k}
    >
      {url ? <img src={url} alt="" width={44} height={44} style={{ objectFit: 'contain' }} /> : <span style={{ width: 44, height: 44 }} />}
      <code className="text-xs text-gray-800 dark:text-gray-100 break-all text-center">{k}</code>
      <span className="text-[11px] text-gray-500 dark:text-gray-400 text-center">{caption}</span>
      {uploaded && (
        <span className="text-[10px] uppercase tracking-wide text-blue-600 dark:text-blue-300">{t('iconLibrary.uploaded', { defaultValue: 'uploaded' })}</span>
      )}
      {extra}
    </li>
  );

  return (
    <DialogShell open={open} onClose={onClose} width="58rem" labelledBy={titleId}>
      <div className="p-5 space-y-4 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 rounded-md">
        <div className="flex justify-between items-start gap-4">
          <div>
            <h2 id={titleId} className="text-lg font-semibold">
              {t('iconLibrary.title', { defaultValue: 'Icon library' })}
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {t('iconLibrary.subtitle', {
                defaultValue:
                  'Pictures that widgets draw from data, by key. Pages and reference lists name the key (e.g. card, shop, games); an upload under a built-in key replaces that picture everywhere.'
              })}
            </p>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label={t('common.close', { defaultValue: 'Close' })}>
            <XIcon size={16} />
          </button>
        </div>

        <fieldset className="border border-gray-200 dark:border-gray-700 rounded-md p-3 space-y-2">
          <legend className="text-sm font-semibold px-1">{t('iconLibrary.uploadTitle', { defaultValue: 'Upload an icon (administrators)' })}</legend>
          <div className="flex flex-wrap gap-3 items-end">
            <label className="flex flex-col text-sm gap-1">
              <span>{t('iconLibrary.key', { defaultValue: 'Key' })}</span>
              <input
                className="input"
                value={key}
                onChange={e => setKey(e.target.value)}
                placeholder="games"
                list="apb-icon-library-keys"
                aria-invalid={!!key && !keyValid}
              />
            </label>
            <label className="flex flex-col text-sm gap-1">
              <span>{t('iconLibrary.label', { defaultValue: 'Label' })}</span>
              <input
                className="input"
                value={label}
                onChange={e => setLabel(e.target.value)}
                placeholder={t('iconLibrary.labelPlaceholder', { defaultValue: 'e.g. Travel' })}
              />
            </label>
            <label className="flex flex-col text-sm gap-1">
              <span>{t('iconLibrary.file', { defaultValue: 'SVG or PNG (max. 200 KB)' })}</span>
              <input
                type="file"
                accept=".svg,.png,.webp,.jpg,.jpeg,.gif,image/svg+xml,image/png,image/webp,image/jpeg,image/gif"
                onChange={e => setFile(e.target.files?.[0] || null)}
              />
            </label>
            <button type="button" className="btn-primary inline-flex items-center" disabled={busy || !file || !keyValid} onClick={upload}>
              <Upload size={16} className="mr-2" />
              {byKey.has(normalisedKey) || builtinIconInfo(normalisedKey)
                ? t('iconLibrary.replace', { defaultValue: 'Replace' })
                : t('iconLibrary.upload', { defaultValue: 'Upload' })}
            </button>
          </div>
          {!!key && !keyValid && (
            <p className="text-xs text-red-600">{t('iconLibrary.keyRule', { defaultValue: 'Lowercase letters, digits, ".", "_" or "-" (max. 64).' })}</p>
          )}
          <datalist id="apb-icon-library-keys">
            {BUILTIN_ICON_KEYS.map(k => (
              <option key={k} value={k} />
            ))}
          </datalist>
          {message && (
            <p role="status" className={`text-sm ${message.tone === 'error' ? 'text-red-600' : 'text-green-700 dark:text-green-400'}`}>
              {message.text}
            </p>
          )}
        </fieldset>

        <div className="flex gap-3 items-center">
          <input
            className="input flex-1"
            value={filter}
            onChange={e => setFilter(e.target.value)}
            placeholder={t('iconLibrary.search', { defaultValue: 'Search icons' })}
            aria-label={t('iconLibrary.search', { defaultValue: 'Search icons' })}
          />
          <label className="flex items-center gap-2 text-sm">
            <span>{t('iconLibrary.set', { defaultValue: 'Built-in set' })}</span>
            <select className="input" value={set} onChange={e => setSet(e.target.value === 'illustrated' ? 'illustrated' : 'line')} data-icon-set="">
              <option value="line">{t('iconLibrary.setLine', { defaultValue: 'Line icons (default)' })}</option>
              <option value="illustrated">{t('iconLibrary.setIllustrated', { defaultValue: 'Illustrated (only where a page asks for it)' })}</option>
            </select>
          </label>
        </div>

        <div className="max-h-[50vh] overflow-y-auto space-y-4">
          {uploads.some(u => !builtinIconInfo(u.key) && match(u.key, u.label)) && (
            <section>
              <h3 className="text-sm font-semibold mb-2">{t('iconLibrary.own', { defaultValue: 'Uploaded icons' })}</h3>
              <ul className="flex flex-wrap gap-2">
                {uploads
                  .filter(u => !builtinIconInfo(u.key) && match(u.key, u.label))
                  .map(u =>
                    tile(
                      u.key,
                      u.dataUrl,
                      u.label || '',
                      <button
                        type="button"
                        className="btn-icon"
                        disabled={busy}
                        onClick={() => remove(u)}
                        aria-label={t('iconLibrary.remove', { defaultValue: 'Remove' })}
                      >
                        <Trash2 size={14} />
                      </button>,
                      true
                    )
                  )}
              </ul>
            </section>
          )}
          {(['entity', 'category', 'state'] as const).map(group => {
            const keys = BUILTIN_ICON_KEYS.filter(k => builtinIconInfo(k)?.group === group && match(k, builtinIconInfo(k)?.label));
            if (!keys.length) return null;
            const heading =
              group === 'entity'
                ? t('iconLibrary.entities', { defaultValue: 'Entities' })
                : group === 'category'
                  ? t('iconLibrary.categories', { defaultValue: 'Categories' })
                  : t('iconLibrary.states', { defaultValue: 'States' });
            return (
              <section key={group}>
                <h3 className="text-sm font-semibold mb-2">{heading}</h3>
                <ul className="flex flex-wrap gap-2">
                  {keys.map(k => {
                    const own = byKey.get(k);
                    return tile(
                      k,
                      own?.dataUrl || builtinIconUrl(k, set, '#3d5f8f'),
                      t(`iconLibrary.builtin.${k}`, { defaultValue: builtinIconInfo(k)?.label }),
                      own ? (
                        <button
                          type="button"
                          className="btn-icon"
                          disabled={busy}
                          onClick={() => remove(own)}
                          title={t('iconLibrary.restore', { defaultValue: 'Remove the upload (built-in picture returns)' })}
                          aria-label={t('iconLibrary.restore', { defaultValue: 'Remove the upload (built-in picture returns)' })}
                        >
                          <Trash2 size={14} />
                        </button>
                      ) : undefined,
                      !!own
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t('iconLibrary.howTo', {
            defaultValue:
              'Use in a graph: Icons and badges -> "Draw nodes as icons", then map values to keys, or give a reference list entry the key as its icon. Any icon name of the icon picker (e.g. ShoppingCart) also works and is drawn on a coloured disc.'
          })}
        </p>
      </div>
    </DialogShell>
  );
};

export default IconLibraryDialog;
