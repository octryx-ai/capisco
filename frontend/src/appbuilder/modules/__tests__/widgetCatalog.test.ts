/**
 * Guards the widget catalog sources in src/appbuilder/modules/catalog/ against the registry.
 * With WIDGET_CATALOG_WRITE=1 (scripts/widget-catalog.mjs) it rewrites their mechanical fields and drafts new widgets.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// jsdom lacks these; some widget modules touch them at import time
(globalThis as any).ResizeObserver = (globalThis as any).ResizeObserver || class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import '../index';
import { getAllComponentModules } from '../registry';
import {
  buildWidgetCatalog, catalogEntry, catalogProblems, catalogText,
  type CatalogModule, type CatalogSources, type CatalogWidget
} from '../widgetCatalog';
import index from '../catalog/index.json';
import common from '../catalog/sharedWidgetMetadata.json';
import layout from '../catalog/layout.json';
import queries from '../catalog/queries.json';

const widgetFiles = import.meta.glob('../catalog/widgets/*.json', { eager: true, import: 'default' });
const catalogDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../catalog');
const FIX = 'Edit src/appbuilder/modules/catalog/, then run: cd frontend && node scripts/widget-catalog.mjs';

const modules = getAllComponentModules() as unknown as CatalogModule[];
const sources: CatalogSources = {
  index, common, layout, queries,
  widgets: Object.fromEntries(Object.entries(widgetFiles).map(([file, w]) => [
    path.basename(file, '.json'), w as CatalogWidget]))
};

describe('widget catalog', () => {
  if (process.env.WIDGET_CATALOG_WRITE === '1') {
    it('rewrites the mechanical half of the catalog sources', () => {
      modules.forEach((m) => fs.writeFileSync(path.join(catalogDir, 'widgets', `${m.type}.json`),
        catalogText(catalogEntry(m, sources.widgets[m.type]))));
      fs.writeFileSync(path.join(catalogDir, 'index.json'),
        catalogText({ version: index.version, widgets: modules.map((m) => m.type) }));
    });
    return;
  }

  it('describes exactly the registered widgets, in order, with every createNew() default', () => {
    expect(modules.length).toBeGreaterThan(0);
    const problems = catalogProblems(modules, sources);
    if (problems.length) {
      throw new Error(`${problems.length} widget catalog problem(s):\n- ${problems.join('\n- ')}\n${FIX}`);
    }
  });

  it('every widget file is named after its type and the merged catalog lists them all', () => {
    Object.entries(sources.widgets).forEach(([name, w]) => expect(w.type).toBe(name));
    const catalog = buildWidgetCatalog(sources);
    expect(catalog.widgets.map((w) => w.type)).toEqual(modules.map((m) => m.type));
    expect(catalog.layout).toBeTruthy();
    expect(catalog.queries).toBeTruthy();
  });
});
