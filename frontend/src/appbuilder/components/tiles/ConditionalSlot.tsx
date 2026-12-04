import React, { createContext, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Repeat2 } from 'lucide-react';
import type { ContainerComponent } from '../../types';
import { resolveBindingString, useBindingContext } from '../../utils/binding';
import { isShown } from '../canvas/ConditionalContainer';
import { conditionOf, plainCondition } from './conditional';
import { conditionWords, variantNames } from './conditionWords';
import './tiles.css';

/** Inside a slot the switch says when each tile shows; the tile itself needs no badge of its own. */
export const InConditionalSlot = createContext(false);

/**
 * For a moment every slot draws all its tiles (one below the other), so that their heights can be measured - "convert
 * to free grid" needs the height of the tile the page does not show right now too.
 */
let showingAll = false;
const showAllListeners = new Set<() => void>();
export const showAllAlternatives = (on: boolean) => {
  showingAll = on;
  showAllListeners.forEach(listener => listener());
};
const useShowingAll = () =>
  useSyncExternalStore(
    listener => {
      showAllListeners.add(listener);
      return () => {
        showAllListeners.delete(listener);
      };
    },
    () => showingAll,
    () => showingAll
  );

/** Whether the page shows the tile right now (null: the condition cannot be read here). */
export const useShownNow = () => {
  const ctx = useBindingContext();
  return (when: string | null): boolean | null => {
    if (!when) return true;
    try {
      return isShown(when.includes('{{') ? resolveBindingString(when, ctx) : when);
    } catch {
      return null;
    }
  };
};

interface Props {
  /** the tiles on this place, in layout order */
  members: ContainerComponent[];
  renderMember: (component: ContainerComponent) => React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  /** extra attributes of the slot element (a grid cell's data attributes) */
  attributes?: Record<string, string | undefined>;
}

/**
 * Editor only: tiles a condition picks between on one place, shown as ONE slot with a "shows now: value ⇄ hint" switch.
 * The condition reads in words where possible (expression in the tooltip); the view draws the tiles as before.
 */
export const ConditionalSlot: React.FC<Props> = ({ members, renderMember, className, style, attributes }) => {
  const { t } = useTranslation();
  const shownNow = useShownNow();
  const names = useMemo(() => variantNames(members, t as any), [members, t]);
  const liveIndex = Math.max(
    0,
    members.findIndex(m => shownNow(conditionOf(m)) === true)
  );
  const [picked, setPicked] = useState<string | null>(null);
  const all = useShowingAll();
  const index = picked !== null && members.some(m => m.id === picked) ? members.findIndex(m => m.id === picked) : liveIndex;
  const active = members[index];
  const when = conditionOf(active);
  const words = when ? conditionWords(when, t as any) : t('tiles.condition.always', { defaultValue: 'always' });
  const tooltip = when ? `${t('tiles.condition.onlyIf', { defaultValue: 'Only visible if' })} ${plainCondition(when)}` : undefined;
  return (
    <div className={`apb-cond-slot${className ? ` ${className}` : ''}`} style={style} data-slot={members.map(m => m.id).join(' ')} {...attributes}>
      <div
        className="apb-cond-switch"
        role="group"
        aria-label={t('tiles.variant.group', { defaultValue: 'Alternatives on this place' })}
        onClick={event => event.stopPropagation()}
        onPointerDown={event => event.stopPropagation()}
      >
        <span className="apb-cond-switch__label">{t('tiles.variant.showsNow', { defaultValue: 'shows now:' })}</span>
        {members.length > 2 ? (
          // more than two alternatives: one short list instead of a row of names wider than the tile
          <select
            value={active.id}
            data-variant-select="true"
            aria-label={t('tiles.variant.group', { defaultValue: 'Alternatives on this place' })}
            onChange={event => setPicked(event.target.value)}
          >
            {members.map((member, i) => (
              <option key={member.id} value={member.id}>
                {names[i]}
              </option>
            ))}
          </select>
        ) : (
          members.map((member, i) => (
            <React.Fragment key={member.id}>
              {i > 0 && <Repeat2 size={11} aria-hidden="true" className="apb-cond-switch__sep" />}
              <button
                type="button"
                aria-pressed={i === index}
                data-variant={member.id}
                title={conditionOf(member) ? `${conditionWords(conditionOf(member)!, t as any)} - ${plainCondition(conditionOf(member)!)}` : undefined}
                onClick={() => setPicked(member.id)}
              >
                {names[i]}
              </button>
            </React.Fragment>
          ))
        )}
        <span className="apb-cond-switch__when" title={tooltip}>
          {words}
        </span>
      </div>
      <InConditionalSlot.Provider value={true}>
        {all ? members.map(member => <React.Fragment key={member.id}>{renderMember(member)}</React.Fragment>) : renderMember(active)}
      </InConditionalSlot.Provider>
    </div>
  );
};
