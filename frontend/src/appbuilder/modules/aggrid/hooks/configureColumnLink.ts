import { internalPageLink } from '../../../utils/pageLink';
import { followInWindow } from '../../../utils/pageWindow';
import { appUrl } from '../../../../basePath';
import React from 'react';
import { ColumnConfig, ExtendedColDef } from '../shared/types';
import i18next from 'i18next';
import { substituteVarsSql } from '../../../utils/textResolve';
import { ValueMappingRenderer } from '../components/renderers/ValueMappingRenderer';
import { rowLinkLabel } from '../../../utils/linkLabel';
import type { ComponentLike } from './useTableColumns';
import type { ObjectLinkTarget } from '../../../../components/Objects/objectTypes';
import { objectPath } from '../../../../components/Objects/objectLinks';
import { storedActiveWorkspace } from '../../../../hooks/activeWorkspaceKey';

const LINK_COLOR = 'var(--apb-primary, #2f5ba8)';

interface ConfigureColumnLinkOptions {
  config: ColumnConfig;
  formatValue: (params: any) => string;
  component: ComponentLike;
  column: string;
  colDef: ExtendedColDef;
  navigateRef: React.MutableRefObject<ReturnType<typeof import('../../../hooks/useOptionalNavigate').useOptionalNavigate>>;
  /** The object type whose keys the column holds, when the grid opted into object links. */
  objectLink?: ObjectLinkTarget;
}

export function configureColumnLink({
  config,
  formatValue,
  component,
  column,
  colDef,
  navigateRef,
  objectLink,
}: ConfigureColumnLinkOptions) {
  // Link columns. Two forms: internal: {"<column>": {"pageId": <id>, "params": {"<name>": "<field>"},
  // "label": "optional"}} external: {"<column>": {"url": "https://host/path?
  /**
   * The cell text of a link column goes through the mapping renderer when the column has a mapping list, otherwise
   * through the plain formatter. A link replaces the cell renderer, so without this a mapped code would show as its raw
   * value.
   */
  const linkLabel = (params: any): any =>
    config.mappingListId
      ? React.createElement(ValueMappingRenderer, params)
      : (params.value === undefined || params.value === null ? '' : formatValue(params));

  /**
   * An empty cell gets no link. GROUPING SETS results leave the other dimension's column empty, and a link there would
   * point at a target without its parameter.
   */
  const linkable = (params: any): boolean =>
    params.value !== undefined && params.value !== null && String(params.value) !== '';

  try {
    const linkColumnsRaw = component.properties?.linkColumns;
    if (linkColumnsRaw) {
      const linkColumns = typeof linkColumnsRaw === 'string' ? JSON.parse(linkColumnsRaw) : linkColumnsRaw;
      const linkCfg = linkColumns ? linkColumns[column] : undefined;
      if (linkCfg && linkCfg.url) {
        colDef.cellRenderer = (params: any) => {
          const href = substituteVarsSql(String(linkCfg.url), params.data)
            .replace(/''/g, "'"); // SQL escaping is not wanted here
          const label = rowLinkLabel(linkCfg,params.data,linkLabel(params),i18next.t.bind(i18next) as any);
          if (!href || href.includes('${') || !linkable(params)) {
            return label;
          }
          return React.createElement('a', {
            href:appUrl(href),
            onClick:(event:React.MouseEvent)=>event.stopPropagation(),
            target: linkCfg.target || '_blank',
            rel: 'noopener noreferrer',
            style: { color: LINK_COLOR, textDecoration: 'underline' }
          }, label);
        };
        return;
      } else if (linkCfg && linkCfg.pageId) {
        colDef.cellRenderer = (params: any) => {
          const destination = internalPageLink(linkCfg,params.data);
          // Link columns show the FORMATTED value too (e.g. a date instead
          // of epoch millis, or the mapping list's label instead of the
          // code) - the link concerns the target, not the presentation.
          const label = rowLinkLabel(linkCfg,params.data,linkLabel(params),i18next.t.bind(i18next) as any);
          if (!linkable(params) || !destination) return label;
          const target = linkCfg.target || '_self';
          return React.createElement('a', {
            href:appUrl(destination),
            onClick:(event:React.MouseEvent)=>{
              event.stopPropagation();
              if (followInWindow(linkCfg, destination, String(label ?? ''), event)) return;
              if (target === '_self' && !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                event.preventDefault();
                navigateRef.current(destination);
              }
            },
            target,
            rel:'noopener noreferrer',
            style: { color: LINK_COLOR, textDecoration: 'underline' }
          }, label);
        };
        return;
      }
    }
  } catch (e) {
    // invalid linkColumns JSON -> render the column normally
  }
  // A configured link column wins; otherwise a column holding object keys opens the object.
  if (objectLink) {
    colDef.cellRenderer = (params: any) => {
      const label = linkLabel(params);
      if (!linkable(params)) return label;
      const destination = objectPath(objectLink.type, String(params.value), storedActiveWorkspace(), objectLink.page);
      return React.createElement('a', {
        href: appUrl(destination),
        onClick: (event: React.MouseEvent) => {
          event.stopPropagation();
          if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
            event.preventDefault();
            navigateRef.current(destination);
          }
        },
        style: { color: LINK_COLOR, textDecoration: 'underline' }
      }, label);
    };
  }
}
