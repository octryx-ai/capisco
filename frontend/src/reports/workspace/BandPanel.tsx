import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import type { HeaderFooterBlock, ReportParameter, RunningBand, SlotName } from '../model/types';
import { HEADER_FOOTER_BLOCKS, headerFooterDef } from '../blocks/registry';
import { MAX_SLOT_BLOCKS } from '../model/defaults';

interface Props {
  kind: 'header' | 'footer';
  band: RunningBand;
  parameters: ReportParameter[];
  onChange: (next: RunningBand) => void;
}

const SLOTS: SlotName[] = ['left', 'center', 'right'];

/** Header or footer: height, first page, and the blocks of the three slots with their options. */
export const BandPanel: React.FC<Props> = ({ kind, band, parameters, onChange }) => {
  const { t } = useTranslation();
  const setSlot = (slot: SlotName, blocks: HeaderFooterBlock[]) => onChange({ ...band, [slot]: blocks });
  const label = (type: string) => t(`reports.headerFooter.${type}`, { defaultValue: headerFooterDef(type)?.label || type });
  const slotLabel = (slot: SlotName) => t(`reports.band.slot.${slot}`, { defaultValue: slot });

  const options = (slot: SlotName, block: HeaderFooterBlock, index: number) => {
    const update = (patch: Partial<HeaderFooterBlock>) =>
      setSlot(
        slot,
        band[slot].map((b, i) => (i === index ? { ...b, ...patch } : b))
      );
    switch (block.type) {
      case 'text':
      case 'confidentiality':
        return (
          <input
            type="text"
            aria-label={t('reports.band.text', { defaultValue: 'Text' })}
            value={block.text || ''}
            placeholder={block.type === 'confidentiality' ? t('reports.band.fromDesign', { defaultValue: 'from the report design' }) : ''}
            onChange={e => update({ text: e.target.value || undefined })}
          />
        );
      case 'logo':
      case 'logo2':
        return (
          <label className="rb-row">
            <span>{t('reports.band.logoHeight', { defaultValue: 'Height (mm)' })}</span>
            <input
              type="number"
              min={3}
              max={40}
              value={Number(block.height) || 8}
              style={{ width: 70 }}
              onChange={e => update({ height: Number(e.target.value) || 8 })}
            />
          </label>
        );
      case 'pageNumber':
        return (
          <select
            aria-label={t('reports.band.format', { defaultValue: 'Format' })}
            value={block.format === 'page' ? 'page' : 'pageOfPages'}
            onChange={e => update({ format: e.target.value })}
          >
            <option value="pageOfPages">{t('reports.band.pageOfPages', { defaultValue: 'Page 3 of 7' })}</option>
            <option value="page">{t('reports.band.pageOnly', { defaultValue: 'Page 3' })}</option>
          </select>
        );
      case 'generatedAt':
        return (
          <select
            aria-label={t('reports.band.format', { defaultValue: 'Format' })}
            value={block.format === 'date' ? 'date' : 'dateTime'}
            onChange={e => update({ format: e.target.value })}
          >
            <option value="dateTime">{t('reports.band.dateTime', { defaultValue: 'Date and time' })}</option>
            <option value="date">{t('reports.band.dateOnly', { defaultValue: 'Date' })}</option>
          </select>
        );
      case 'period':
      case 'tenant': {
        const candidates = parameters.filter(p => p.type === block.type);
        return (
          <select
            aria-label={t('reports.band.parameter', { defaultValue: 'Parameter' })}
            value={block.parameter || ''}
            onChange={e => update({ parameter: e.target.value || undefined })}
          >
            <option value="">{t('reports.band.firstParameter', { defaultValue: 'first of its type' })}</option>
            {candidates.map(p => (
              <option key={p.name} value={p.name}>
                {p.label || p.name}
              </option>
            ))}
          </select>
        );
      }
      default:
        return null;
    }
  };

  return (
    <div className="rb-field" style={{ gap: 8 }}>
      <span className="rb-lbl">
        {kind === 'header' ? t('reports.band.header', { defaultValue: 'Header' }) : t('reports.band.footer', { defaultValue: 'Footer' })}
      </span>
      <label className="rb-row">
        <span>{t('reports.band.height', { defaultValue: 'Height (mm)' })}</span>
        <input
          type="number"
          min={0}
          max={40}
          value={band.height}
          style={{ width: 80 }}
          onChange={e => onChange({ ...band, height: Math.min(40, Math.max(0, Number(e.target.value) || 0)) })}
        />
      </label>
      <label className="rb-check">
        <input type="checkbox" checked={band.showOnFirstPage} onChange={e => onChange({ ...band, showOnFirstPage: e.target.checked })} />
        {t('reports.band.firstPage', { defaultValue: 'Also on the first page' })}
      </label>
      {SLOTS.map(slot => (
        <div key={slot} className="rb-slot" role="group" aria-label={slotLabel(slot)}>
          <span className="rb-slot__title">{slotLabel(slot)}</span>
          {band[slot].map((block, index) => (
            <div key={index} className="rb-card" style={{ padding: 6 }}>
              <div className="rb-chip" style={{ border: 0, padding: 0, background: 'none' }}>
                <span>{label(block.type)}</span>
                <button
                  type="button"
                  className="rb-btn rb-btn--icon"
                  disabled={index === 0}
                  onClick={() => {
                    const list = [...band[slot]];
                    [list[index - 1], list[index]] = [list[index], list[index - 1]];
                    setSlot(slot, list);
                  }}
                  aria-label={t('reports.block.moveUp', { defaultValue: 'Move up' })}
                >
                  <ArrowUp size={12} />
                </button>
                <button
                  type="button"
                  className="rb-btn rb-btn--icon"
                  disabled={index === band[slot].length - 1}
                  onClick={() => {
                    const list = [...band[slot]];
                    [list[index + 1], list[index]] = [list[index], list[index + 1]];
                    setSlot(slot, list);
                  }}
                  aria-label={t('reports.block.moveDown', { defaultValue: 'Move down' })}
                >
                  <ArrowDown size={12} />
                </button>
                <button
                  type="button"
                  className="rb-btn rb-btn--icon rb-btn--danger"
                  onClick={() =>
                    setSlot(
                      slot,
                      band[slot].filter((_, i) => i !== index)
                    )
                  }
                  aria-label={t('reports.block.delete', { defaultValue: 'Delete' })}
                >
                  <Trash2 size={12} />
                </button>
              </div>
              {options(slot, block, index)}
            </div>
          ))}
          <select
            aria-label={t('reports.band.add', { defaultValue: 'Add block' })}
            value=""
            disabled={band[slot].length >= MAX_SLOT_BLOCKS}
            onChange={e => {
              if (e.target.value) setSlot(slot, [...band[slot], { type: e.target.value as any }]);
            }}
          >
            <option value="">{t('reports.band.add', { defaultValue: 'Add block' })}</option>
            {HEADER_FOOTER_BLOCKS.map(b => (
              <option key={b.type} value={b.type}>
                {t(`reports.headerFooter.${b.type}`, { defaultValue: b.label })}
              </option>
            ))}
          </select>
        </div>
      ))}
    </div>
  );
};
