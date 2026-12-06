import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, FolderTree } from 'lucide-react';
import type { ConceptPath } from './objectTypes';

/** Where an object sits in each taxonomy, root first; every step opens the taxonomy browser at that concept. */
export const ConceptBreadcrumbs: React.FC<{ concepts: ConceptPath[]; workspace: string | null }> = ({ concepts, workspace }) => {
  if (!concepts.length) return null;
  const link = (taxonomy: string, code: string) => {
    const query = new URLSearchParams({ taxonomy, concept: code, ...(workspace ? { workspace } : {}) });
    return `/taxonomies?${query.toString()}`;
  };
  return (
    <div className="obj-crumbs">
      {concepts.map(c => (
        <nav key={`${c.taxonomy}:${c.property}`} className="obj-crumbs__row" aria-label={c.taxonomyName}>
          <FolderTree className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="obj-muted">{c.taxonomyName}</span>
          {c.path.map((step, i) => (
            <React.Fragment key={step.code}>
              <ChevronRight className="h-3 w-3 obj-muted" aria-hidden="true" />
              <Link to={link(c.taxonomy, step.code)} aria-current={i === c.path.length - 1 ? 'page' : undefined}>
                {step.label}
              </Link>
            </React.Fragment>
          ))}
        </nav>
      ))}
    </div>
  );
};
