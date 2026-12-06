import React from 'react';
import { Route } from 'react-router-dom';
import WorkspaceMemberRoute from './WorkspaceMemberRoute';

const OntologyEditorPage = React.lazy(() => import('../components/DataManagement/Ontology/OntologyEditorPage'));
const ObjectSearchPage = React.lazy(() => import('../components/Objects/ObjectSearchPage'));
const ObjectPage = React.lazy(() => import('../components/Objects/ObjectPage'));
const ObjectExplorerPage = React.lazy(() => import('../components/Objects/explorer/ObjectExplorerPage'));
const TaxonomyBrowserPage = React.lazy(() => import('../components/Objects/taxonomy/TaxonomyBrowserPage'));

/**
 * The ontology editor (opened from a workspace's settings, or Administration for administrators) and the object
 * pages every user of a workspace reads. Called as a function so the routes sit directly inside the layout route.
 */
export const ontologyRoutes = () => (
  <>
    <Route element={<WorkspaceMemberRoute />}>
      <Route path="ontology" element={<OntologyEditorPage />} />
    </Route>
    <Route path="objects" element={<ObjectSearchPage />} />
    <Route path="objects/explore/:type/:id" element={<ObjectExplorerPage />} />
    <Route path="objects/:type/:id" element={<ObjectPage />} />
    <Route path="taxonomies" element={<TaxonomyBrowserPage />} />
  </>
);
