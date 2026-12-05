import { AlertTriangle, Info, Wrench } from 'lucide-react';
import { utcDateTimeInputProps } from '../../ui/utcDateTime';
import { type BannerKind, type BannerView } from '../../../help/api';
import type { TFunc } from '../../../utils/translateFunction';

/** Banner administration model: kinds, status, limits, the empty draft and validation. */
export const KINDS: { kind: BannerKind; icon: typeof Info }[] = [
  { kind: 'INFO', icon: Info },
  { kind: 'WARNING', icon: AlertTriangle },
  { kind: 'MAINTENANCE', icon: Wrench }
];
export const KIND_TEXT: Record<BannerKind, string> = { INFO: 'Information', WARNING: 'Warning', MAINTENANCE: 'Maintenance' };
export const STATUS_TEXT: Record<string, string> = { ACTIVE: 'Active', SCHEDULED: 'Scheduled', EXPIRED: 'Expired', DISABLED: 'Off' };
export const TITLE_MAX = 120;
export const MESSAGE_MAX = 500;
/** Square cx-badge tone per status; expired and off stay neutral. */
export const STATUS_BADGE: Record<string, string> = {
  ACTIVE: 'cx-badge cx-badge--ok',
  SCHEDULED: 'cx-badge cx-badge--warn',
  EXPIRED: 'cx-badge',
  DISABLED: 'cx-badge'
};

/** Minutes are what a notice is planned in; the shared UTC control would offer milliseconds. */
export const minuteInput = (iso: string | null) => {
  const props = utcDateTimeInputProps(iso || '');
  return { ...props, step: 60, value: props.value.slice(0, 16) };
};

export const empty = (): BannerView => ({
  kind: 'INFO',
  dismissible: true,
  startsAt: null,
  endsAt: null,
  enabled: true,
  applicationId: null,
  roles: [],
  linkUrl: null,
  texts: {}
});

/** Computed for a draft the server has not seen yet; the list uses the server's word. */
export function bannerStatus(b: Pick<BannerView, 'enabled' | 'startsAt' | 'endsAt' | 'status'>, now = Date.now()) {
  if (b.status) return b.status;
  if (!b.enabled) return 'DISABLED';
  if (b.startsAt && Date.parse(b.startsAt) > now) return 'SCHEDULED';
  if (b.endsAt && Date.parse(b.endsAt) <= now) return 'EXPIRED';
  return 'ACTIVE';
}

/** What a banner needs before it can be saved; keys are field names, values the message. */
export function validateBanner(b: BannerView, defaultCode: string | undefined, t: TFunc) {
  const errors: Record<string, string> = {};
  const main = defaultCode ? b.texts[defaultCode] : undefined;
  if (!main?.title?.trim()) errors.title = t('bannerAdmin.titleRequired', { defaultValue: 'A title in the default language is required' });
  Object.values(b.texts).forEach(x => {
    if ((x.title || '').length > TITLE_MAX) errors.title = t('bannerAdmin.tooLong', { defaultValue: 'At most {{max}} characters', max: TITLE_MAX });
    if ((x.message || '').length > MESSAGE_MAX) errors.message = t('bannerAdmin.tooLong', { defaultValue: 'At most {{max}} characters', max: MESSAGE_MAX });
  });
  if (b.linkUrl && !/^(https:\/\/\S+|\/(?!\/)\S*)$/i.test(b.linkUrl.trim()))
    errors.linkUrl = t('bannerAdmin.linkInvalid', { defaultValue: 'Use an https:// address or a path inside Capisco' });
  if (b.startsAt && b.endsAt && Date.parse(b.endsAt) <= Date.parse(b.startsAt))
    errors.endsAt = t('bannerAdmin.endBeforeStart', { defaultValue: 'The end has to be after the start' });
  return errors;
}

export const filled = (b: BannerView, code: string) => Boolean(b.texts[code]?.title?.trim());
