import { collectQueries } from './pageCheck';
import { headerFilterNames, parsePageFilters } from '../pagefilters/model';
import type { Environment, Finding } from './staticCheck/findingTypes';
import { isObject, text, tiles } from './staticCheck/layoutTiles';
import { rulePlaceholders, ruleTemplate } from './staticCheck/placeholderRules';
import { ruleTileWithoutContent, ruleTileWithoutQuery } from './staticCheck/emptyTileRules';
import { ruleFieldMapping } from './staticCheck/fieldMappingRule';
import { ruleColumnsWithoutData, ruleRawHeadings } from './staticCheck/gridColumnRules';
import { ruleEventWithoutSender } from './staticCheck/selectionSenderRule';
import { ruleLinkFields, ruleLinkTargets } from './staticCheck/linkRules';
import { ruleTranslations } from './staticCheck/translationRule';
import { ruleAccess } from './staticCheck/accessRule';
import { ruleDrawerMissing } from './staticCheck/drawerRule';

/*
 * "Check page" stage 1: finds what already follows from the layout, without browser or database.
 * Errors are wrong in every environment, hints CAN be intentional; every message says what to do.
 */

export type { Severity, RuleName, Finding, PageInfo, Environment } from './staticCheck/findingTypes';
export { menuLeadsTo } from './staticCheck/accessRule';

/**
 * Checks a layout without asking anybody.
 * Without an environment only the rules that decide from the layout alone run.
 */
export const checkStatic = (layout: unknown, environment: Environment = {}): Finding[] => {
  const findings: Finding[] = [];
  if (!isObject(layout)) return findings;

  const all = tiles(layout);
  const queries = collectQueries(layout);
  // Name -> statement: the field mapping rule reads the columns of the named query.
  const namedQueryNames = new Map<string, string>();
  if (Array.isArray(layout.queries)) {
    for (const entry of layout.queries) {
      const n = isObject(entry) ? text(entry.name) : undefined;
      if (n) namedQueryNames.set(n, (isObject(entry) ? text(entry.sql) : undefined) ?? '');
    }
  }

  const settings = isObject(layout.settings) ? layout.settings : null;
  rulePlaceholders(queries, all, findings, headerFilterNames(parsePageFilters(settings)), settings?.crossFilter === 'on');
  ruleTemplate(queries, findings);
  ruleTileWithoutQuery(all, new Set(namedQueryNames.keys()), findings);
  ruleFieldMapping(all, namedQueryNames, findings);
  ruleColumnsWithoutData(all, namedQueryNames, findings);
  ruleTileWithoutContent(all, findings);
  ruleEventWithoutSender(all, findings);
  ruleLinkFields(all, findings);
  ruleRawHeadings(all, findings);
  ruleLinkTargets(all, environment, findings);
  ruleTranslations(layout, environment, findings);
  ruleAccess(environment, findings);
  ruleDrawerMissing(layout, all, findings);

  return findings;
};

/** Counter for the head of the report. */
export const countFindings = (findings: Finding[]): { error: number; hints: number } => ({
  error: findings.filter(f => f.severity === 'error').length,
  hints: findings.filter(f => f.severity === 'hint').length
});
