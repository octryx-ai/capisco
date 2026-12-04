import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Upload } from 'lucide-react';
import type { BrandProfile } from '../model/types';
import { type LogoSlot } from '../api/brandApi';
import { useAssetUrl } from './AssetImage';

export const LogoField: React.FC<{
  slot: LogoSlot;
  brand: BrandProfile;
  busy: boolean;
  problem: string | null;
  onFile: (file: File | undefined) => void;
  onRemove: () => void;
}> = ({ slot, brand, busy, problem, onFile, onRemove }) => {
  const { t } = useTranslation();
  const [over, setOver] = useState(false);
  const asset = slot === 'logo' ? brand.logo : brand.logo2;
  const url = useAssetUrl(asset);
  const inputId = `rb-logo-${slot}`;
  return (
    <div
      className={`rb-drop${over ? ' is-over' : ''}`}
      onDragOver={e => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={e => {
        e.preventDefault();
        setOver(false);
        onFile(e.dataTransfer.files?.[0]);
      }}
    >
      <span className="rb-logo">{url ? <img src={url} alt="" /> : slot === 'logo' ? brand.name || 'Logo' : '–'}</span>
      <div className="rb-field" style={{ flex: 1 }}>
        <b>{slot === 'logo' ? t('reports.brand.logo', { defaultValue: 'Logo' }) : t('reports.brand.logo2', { defaultValue: 'Second logo (optional)' })}</b>
        <span className="rb-hint">{t('reports.brand.logoHint', { defaultValue: 'SVG or PNG, max. 1 MB (SVG 512 KB) - drop it here or choose a file' })}</span>
        <div className="rb-row" style={{ justifyContent: 'flex-start' }}>
          <label htmlFor={inputId} className="rb-btn" aria-disabled={busy}>
            <Upload size={13} /> {t('reports.brand.choose', { defaultValue: 'Choose file' })}
          </label>
          <input
            id={inputId}
            type="file"
            accept="image/png,image/svg+xml,.png,.svg"
            style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
            disabled={busy}
            onChange={e => {
              onFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {asset && (
            <button type="button" className="rb-btn rb-btn--danger" onClick={onRemove} disabled={busy}>
              {t('reports.brand.removeLogo', { defaultValue: 'Remove' })}
            </button>
          )}
        </div>
        {problem && (
          <span className="rb-err" role="alert">
            {problem}
          </span>
        )}
      </div>
    </div>
  );
};
