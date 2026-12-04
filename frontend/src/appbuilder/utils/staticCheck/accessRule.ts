import { slugify } from '../slug';
import type { Environment, Finding, PageInfo } from './findingTypes';

/**
 * Does a menu entry lead to this page, by readable address (last segment = page slug) or technical `/appbuilder/<id>/view`?
 * Exported because the caller only searches for links when the answer is "no".
 */
export const menuLeadsTo = (page: PageInfo, paths: string[]): boolean => {
  const adresse = slugify(page.slug || page.name || '');
  return paths.some(path => {
    const rein = String(path || '').split('?')[0].replace(/\/+$/, '');
    if (rein === `/appbuilder/${page.id}/view`) return true;
    const last = rein.slice(rein.lastIndexOf('/') + 1);
    return last !== '' && last === adresse;
  });
};

/**
 * A page that neither a menu nor another page's link leads to.
 * Only a hint: a detail page meant to open exclusively from a link is a correct design.
 */
export const ruleAccess = (environment: Environment, findings: Finding[]): void => {
  const page = environment.thisPage;
  if (!page || !environment.menuPaths || !environment.linkedFrom) return;
  if (menuLeadsTo(page, environment.menuPaths)) return;

  const links = environment.linkedFrom.filter(id => Number(id) !== Number(page.id));
  if (links.length > 0) return;

  findings.push({
    rule: 'noAccess',
    severity: 'hint',
    key: `noAccess:${page.id}`,
    text: 'pageCheck.static.noWayIn',
    values: { page: page.name ?? String(page.id) }
  });
};
