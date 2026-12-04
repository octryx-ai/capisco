/**
 * How serious a finding is. An error is wrong in every environment; a hint is what CAN be intentional.
 */
export type Severity = 'error' | 'hint';

/** The rules of the static page check. */
export type RuleName =
  /** A placeholder that nobody on this page can fill. */
  | 'placeholderWithoutSource'
  /** The query is still the template the tile was created with. */
  | 'templateNotFilledIn'
  /** A data tile without a query or without a data source. */
  | 'tileWithoutQuery'
  /** Query and data source are there, but the field mapping is wrong. */
  | 'fieldMappingMissing'
  /** A visible column that the tile's query does not return. */
  | 'columnWithoutData'
  /** A text tile with an empty template - it never shows anything. */
  | 'tileWithoutContent'
  /** Listens for a row selection that nobody on this page sends. */
  | 'eventWithoutSender'
  /** Link to a page that does not exist. */
  | 'targetPageMissing'
  /** Link to a page that has never been published. */
  | 'targetPageNotPublished'
  /** Link passes on a field that no query of the page returns. */
  | 'linkFieldMissing'
  /** The column header is the raw database column name. */
  | 'rawHeading'
  /** A t: key without a translation in an active language. */
  | 'translationMissing'
  /** No menu and no link leads to the page. */
  | 'noAccess'
  /** Opens or closes a drawer that is not a drawer container of this page. */
  | 'drawerMissing';

export interface Finding {
  rule: RuleName;
  severity: Severity;
  /** Unique within one run - path or tile plus rule. */
  key: string;
  /** i18n key of the message text. */
  text: string;
  /** Values for interpolating the text. */
  values: Record<string, string | number>;
  componentId?: string;
  componentType?: string;
}

/** What has to be known about a page in order to link to it. */
export interface PageInfo {
  id: number;
  name?: string;
  /** Technical name for the address; if absent, the display name applies. */
  slug?: string | null;
  /** Is there a published revision? */
  published?: boolean;
}

/**
 * What the check knows about the world OUTSIDE this layout.
 * Every piece is optional: a rule whose input is missing stays silent rather than guessing.
 */
export interface Environment {
  /** All pages that can be linked to. */
  pages?: PageInfo[];
  /** The page under check itself - for reachability. */
  thisPage?: PageInfo;
  /** Paths of all menu entries, flat and unordered. */
  menuPaths?: string[];
  /** Ids of the pages that link to THIS page. */
  linkedFrom?: number[];
  /** Active languages, the default one marked. */
  languages?: { code: string; name?: string; isDefault?: boolean }[];
  /** Existing translation keys per language code. */
  translations?: Record<string, string[]>;
}
