import React from 'react';
import { useTranslation } from 'react-i18next';
import { BODY_BLOCKS, HEADER_FOOTER_BLOCKS } from '../blocks/registry';

export const DRAG_BODY = 'application/x-capisco-report-block';
export const DRAG_BAND = 'application/x-capisco-report-band';

interface Props {
  onAddBlock: (key: string) => void;
  onAddBandBlock: (type: string) => void;
  disabled?: boolean;
}

/**
 * The building blocks on the left: header & footer, content, page. Click (or Enter) adds after the selection;
 * drag drops after the block (or into the band) under the pointer.
 */
export const Palette: React.FC<Props> = ({ onAddBlock, onAddBandBlock, disabled }) => {
  const { t } = useTranslation();
  const item = (kind: 'body' | 'band', key: string, glyph: string, label: string) => (
    <button
      key={`${kind}:${key}`}
      type="button"
      className="rb-item"
      draggable={!disabled}
      disabled={disabled}
      onDragStart={e => { e.dataTransfer.setData(kind === 'body' ? DRAG_BODY : DRAG_BAND, key); e.dataTransfer.effectAllowed = 'copy'; }}
      onClick={() => (kind === 'body' ? onAddBlock(key) : onAddBandBlock(key))}
      title={kind === 'body'
        ? t('reports.palette.addHint', { defaultValue: 'Adds after the selected block - or drag it onto the page' })
        : t('reports.palette.addBandHint', { defaultValue: 'Adds to the selected header or footer - or drag it onto one' })}
    >
      <i aria-hidden="true">{glyph}</i>{label}
    </button>
  );
  return (
    <nav className="rb-pane" aria-label={t('reports.palette.title', { defaultValue: 'Building blocks' })}>
      <span className="rb-lbl">{t('reports.palette.headerFooter', { defaultValue: 'Header & footer' })}</span>
      {HEADER_FOOTER_BLOCKS.map(b => item('band', b.type, b.glyph, t(`reports.headerFooter.${b.type}`, { defaultValue: b.label })))}
      <span className="rb-lbl">{t('reports.palette.content', { defaultValue: 'Content' })}</span>
      {BODY_BLOCKS.filter(b => b.group === 'content').map(b => item('body', b.key, b.glyph, t(`reports.block.${b.key}`, { defaultValue: b.label })))}
      <span className="rb-lbl">{t('reports.palette.page', { defaultValue: 'Page' })}</span>
      {BODY_BLOCKS.filter(b => b.group === 'page').map(b => item('body', b.key, b.glyph, t(`reports.block.${b.key}`, { defaultValue: b.label })))}
    </nav>
  );
};
