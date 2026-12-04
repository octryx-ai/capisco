import React, { useId, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { readStored, writeStored } from './storage';
import { usePropsSearchQuery } from './frameContext';

export interface PropSectionProps {
  /** Stable key; the open state is remembered per key (e.g. "button.action"). */
  id: string;
  title: string;
  icon?: React.ReactNode;
  /** One line shown in the header while the section is collapsed. */
  summary?: React.ReactNode;
  defaultOpen?: boolean;
  /** "nested" for a section inside another section (lighter frame). */
  variant?: 'card' | 'nested';
  /**
   * Mount the body only once the section is shown (opened, or opened by an
   * active search) and keep it mounted afterwards. For content that loads from
   * the server or is expensive to build; plain fields stay eager so the search
   * filter can always reach them.
   */
  lazy?: boolean;
  children: React.ReactNode;
}

const storageKey = (id: string) => `section.${id}`;

/**
 * A collapsible settings card whose header button is named exactly by its title (the summary is only its description).
 * The body stays mounted while collapsed so panels keep state and search can look inside; an active search shows it open.
 */
export const PropSection: React.FC<PropSectionProps> = ({
  id, title, icon, summary, defaultOpen = false, variant = 'card', lazy = false, children
}) => {
  const uid = useId();
  const [stored, setStored] = useState<boolean>(() => {
    const value = readStored(storageKey(id));
    return value === null ? defaultOpen : value === '1';
  });
  const searching = usePropsSearchQuery().trim() !== '';
  const open = searching || stored;
  const [shownOnce, setShownOnce] = useState(open);
  if (open && !shownOnce) setShownOnce(true);
  const toggle = () => {
    const next = !open;
    setStored(next);
    writeStored(storageKey(id), next ? '1' : '0');
  };
  const titleId = `${uid}-title`, bodyId = `${uid}-body`, summaryId = `${uid}-summary`;
  const showSummary = !open && summary !== undefined && summary !== null && summary !== '';

  return (
    <div role="group" aria-labelledby={titleId} className={`apb-prop-section apb-prop-section--${variant}`}
      data-prop-section={id} data-open={open ? 'true' : 'false'}>
      <button type="button" className="apb-prop-section__header" aria-expanded={open} aria-controls={bodyId}
        aria-describedby={showSummary ? summaryId : undefined} onClick={toggle}>
        <ChevronRight size={14} aria-hidden="true" className="apb-prop-section__chevron" />
        {icon && <span className="apb-prop-section__icon" aria-hidden="true">{icon}</span>}
        <span id={titleId} className="apb-prop-section__title" data-prop-label>{title}</span>
        {showSummary && <span id={summaryId} className="apb-prop-section__summary" aria-hidden="true">{summary}</span>}
      </button>
      <div id={bodyId} className="apb-prop-section__body" hidden={!open}>
        {(!lazy || open || shownOnce) && children}
      </div>
    </div>
  );
};
