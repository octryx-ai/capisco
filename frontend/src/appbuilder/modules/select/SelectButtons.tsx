import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown } from 'lucide-react';
import { RecordIcon } from '../RecordIcon';
import { resolveI18n } from '../../utils/textResolve';
import { splitOverflow } from './buttonOverflow';

/**
 * The option buttons of a select in button mode: overflow 'wrap' (default) wraps them, 'menu' keeps one measured line
 * and moves the rest into a "More" menu while the selected option stays visible. The menu renders into <body> so a
 * short header tile does not clip it.
 */

export interface ButtonOption {
  label: string;
  value: string;
  icon?: string;
  tone?: string;
}

interface Props {
  options: ButtonOption[];
  value: string;
  onChoose: (value: string) => void;
  onBlur: () => void;
  disabled: boolean;
  compact: boolean;
  overflow: 'wrap' | 'menu';
  maxVisible?: number;
  labelledBy?: string;
  ariaLabel?: string;
}

export const SelectButtons: React.FC<Props> = ({ options, value, onChoose, onBlur, disabled, compact, overflow, maxVisible, labelledBy, ariaLabel }) => {
  const { t } = useTranslation();
  const menuMode = overflow === 'menu';
  const rowRef = useRef<HTMLDivElement | null>(null);
  const measureRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [widths, setWidths] = useState<number[]>([]);
  const [moreWidth, setMoreWidth] = useState(0);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLButtonElement | null>(null);
  const iconSize = compact ? 14 : 16;
  const signature = options.map(o => `${o.value}|${o.label}|${o.icon || ''}`).join('\u0001') + (compact ? '|c' : '');

  // Width of the row (follows the container)
  useEffect(() => {
    if (!menuMode || !rowRef.current) return;
    const el = rowRef.current;
    const read = () => setWidth(el.clientWidth);
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [menuMode]);
  // Natural width of every button and of the More button (an invisible row with all of them)
  useLayoutEffect(() => {
    if (!menuMode || !measureRef.current) return;
    const items = Array.from(measureRef.current.querySelectorAll<HTMLElement>('[data-measure]'));
    setWidths(items.filter(el => el.dataset.measure !== 'more').map(el => el.getBoundingClientRect().width));
    setMoreWidth(items.find(el => el.dataset.measure === 'more')?.getBoundingClientRect().width || 0);
  }, [menuMode, signature]);

  const selectedIndex = options.findIndex(o => o.value === value);
  const split = useMemo(() => {
    const all = options.map((_, i) => i);
    // Not measured yet (first frame, or jsdom without layout): everything on the line, unless a cap says otherwise
    if (!menuMode) return { visible: all, hidden: [] as number[] };
    if (!width || widths.length !== options.length) {
      if (!maxVisible || options.length <= maxVisible) return { visible: all, hidden: [] as number[] };
      return splitOverflow({ widths: options.map(() => 0), available: 1, gap: 0, moreWidth: 0, selected: selectedIndex, maxVisible });
    }
    const gap = compact ? 6 : 8;
    return splitOverflow({ widths, available: width, gap, moreWidth, selected: selectedIndex, maxVisible });
  }, [menuMode, width, widths, moreWidth, options, selectedIndex, maxVisible, compact]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (menuRef.current?.contains(event.target as Node) || moreRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDown, true);
    return () => document.removeEventListener('mousedown', onDown, true);
  }, [open]);
  useEffect(() => {
    if (open) menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]')[cursor]?.focus({ preventScroll: true });
  }, [open, cursor]);
  // Where the menu opens: under the More button, right-aligned, kept in the window; follows scrolling and resizing
  const [anchor, setAnchor] = useState<{ top: number; right: number } | null>(null);
  useLayoutEffect(() => {
    if (!open || !moreRef.current) return;
    const place = () => {
      const rect = moreRef.current!.getBoundingClientRect();
      setAnchor({ top: rect.bottom + 6, right: Math.max(8, window.innerWidth - rect.right) });
    };
    place();
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', place, { capture: true } as any);
    };
  }, [open]);

  const button = (option: ButtonOption, index: number, extra: Record<string, unknown> = {}) => (
    <button
      key={`${option.value}-${index}`}
      type="button"
      aria-pressed={value === option.value}
      data-tone={option.tone}
      disabled={disabled}
      onBlur={onBlur}
      onClick={() => onChoose(option.value)}
      {...extra}
    >
      <RecordIcon name={option.icon} size={iconSize} />
      {resolveI18n(option.label, t)}
    </button>
  );
  const hidden = split.hidden.map(i => options[i]);
  const hiddenSelected = hidden.some(o => o.value === value);
  const moreLabel = t('widget.select.more', { defaultValue: 'More' });
  const close = (focusMore = true) => {
    setOpen(false);
    if (focusMore) moreRef.current?.focus();
  };

  return (
    <div
      className={`apb-select-buttons${compact ? ' apb-select-buttons--compact' : ''}${menuMode ? ' apb-select-buttons--line' : ''}`}
      role="group"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : ariaLabel}
      ref={rowRef}
    >
      {split.visible.map(i => button(options[i], i))}
      {hidden.length > 0 && (
        <div className="apb-select-more">
          <button
            ref={moreRef}
            type="button"
            className="apb-select-more__toggle"
            aria-haspopup="menu"
            aria-expanded={open}
            disabled={disabled}
            data-selected={hiddenSelected ? 'true' : undefined}
            onClick={() => {
              setCursor(0);
              setOpen(v => !v);
            }}
            onKeyDown={event => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                setCursor(event.key === 'ArrowUp' ? hidden.length - 1 : 0);
                setOpen(true);
              }
            }}
          >
            {moreLabel}
            <span className="apb-select-more__count">{hidden.length}</span>
            <ChevronDown size={iconSize - 2} aria-hidden />
          </button>
          {open &&
            createPortal(
              <div
                ref={menuRef}
                role="menu"
                aria-label={moreLabel}
                className="apb-select-more__menu apb-select-buttons"
                style={{ position: 'fixed', top: anchor?.top ?? -9999, right: anchor?.right ?? 0 }}
                onKeyDown={event => {
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    close();
                  } else if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    setCursor(c => (c + 1) % hidden.length);
                  } else if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    setCursor(c => (c - 1 + hidden.length) % hidden.length);
                  } else if (event.key === 'Home') {
                    event.preventDefault();
                    setCursor(0);
                  } else if (event.key === 'End') {
                    event.preventDefault();
                    setCursor(hidden.length - 1);
                  } else if (event.key === 'Tab') setOpen(false);
                }}
              >
                {hidden.map((option, i) => (
                  <button
                    key={`${option.value}-${i}`}
                    type="button"
                    role="menuitemradio"
                    aria-checked={value === option.value}
                    data-tone={option.tone}
                    tabIndex={i === cursor ? 0 : -1}
                    onClick={() => {
                      onChoose(option.value);
                      close();
                    }}
                  >
                    <RecordIcon name={option.icon} size={iconSize} />
                    <span>{resolveI18n(option.label, t)}</span>
                    {value === option.value && <Check size={13} aria-hidden className="apb-select-more__check" />}
                  </button>
                ))}
              </div>,
              document.body
            )}
        </div>
      )}
      {menuMode && (
        <div ref={measureRef} className="apb-select-buttons__measure" aria-hidden="true">
          {options.map((option, i) => (
            <button key={`m-${option.value}-${i}`} type="button" tabIndex={-1} data-measure={i} data-tone={option.tone}>
              <RecordIcon name={option.icon} size={iconSize} />
              {resolveI18n(option.label, t)}
            </button>
          ))}
          <button type="button" tabIndex={-1} data-measure="more" className="apb-select-more__toggle">
            {moreLabel}
            <span className="apb-select-more__count">{options.length}</span>
            <ChevronDown size={iconSize - 2} />
          </button>
        </div>
      )}
    </div>
  );
};
