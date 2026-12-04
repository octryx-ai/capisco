import type { Revision } from '../../types';

/**
 * Where the page stands, in plain words for the page bar. Revisions are "major.minor": 0.n are drafts (what
 * "Save" writes), N.0 are published versions (what "Publish" makes of the latest draft - readers see the newest).
 */

export type PublishState =
  /** nothing saved yet */
  | 'new'
  /** saved as a draft, never published */
  | 'never'
  /** a draft newer than what readers see */
  | 'draftNewer'
  /** readers see the latest saved state */
  | 'published'
  /** the history could not be read */
  | 'unknown';

export interface PageStatus {
  dirty: boolean;
  state: PublishState;
  /** id of the latest draft, e.g. "0.12" */
  draft?: string;
  /** id of the version readers see, e.g. "3.0" */
  published?: string;
  /** "Publish" has something to do: unsaved changes or a draft newer than the published version */
  canPublish: boolean;
}

const parts = (id: string) => {
  const [major, minor] = String(id).split('.').map(n => Number(n));
  return { major: Number.isFinite(major) ? major : 0, minor: Number.isFinite(minor) ? minor : 0 };
};

export const pageStatus = (revisions: Revision[] | null | undefined, dirty: boolean, historyFailed = false): PageStatus => {
  if (historyFailed) return { dirty, state: 'unknown', canPublish: true };
  const list = Array.isArray(revisions) ? revisions : [];
  const drafts = list.filter(r => parts(r.id).major === 0).sort((a, b) => parts(b.id).minor - parts(a.id).minor);
  const published = list.filter(r => parts(r.id).major > 0).sort((a, b) => parts(b.id).major - parts(a.id).major);
  const draft = drafts[0];
  const live = published[0];
  if (!draft && !live) return { dirty, state: 'new', canPublish: dirty };
  if (!live) return { dirty, state: 'never', draft: draft.id, canPublish: true };
  if (!draft) return { dirty, state: 'published', published: live.id, canPublish: dirty };
  // a published version names the draft it came from ("Published from draft 0.n"); else the later one wins
  const from = /draft\s+0\.(\d+)/i.exec(String(live.comment || ''));
  const newer = from ? parts(draft.id).minor > Number(from[1]) : Date.parse(draft.timestamp) > Date.parse(live.timestamp);
  return newer
    ? { dirty, state: 'draftNewer', draft: draft.id, published: live.id, canPublish: true }
    : { dirty, state: 'published', draft: draft.id, published: live.id, canPublish: dirty };
};
