import React from 'react';
import { useTranslation } from 'react-i18next';
import { ComponentRenderProps } from '../registry';
import { resolveI18n, substituteVarsHtml, substituteVarsInTitle } from '../../utils/textResolve';
import { sanitizeHtml } from '../../utils/safeHtml';
import { useDetailRow } from '../../hooks/useDetailRow';

/**
 * HTML tile: `properties.html` is the template and `content` the title (without `properties.html` the content is the
 * HTML and there is no title). `${field}` placeholders come from the tile's own detailQuery row or the page selection
 * (`listenTo`, default 'capiscoSelectedRow'), and `splitSeparator` renders the result as a list.
 */

/** Editor only: so that the tile does not look empty there. */
const SAMPLE_ROW = {
  example: 'Sample value',
  hints: 'Hint A | Hint B'
};

const PLACEHOLDER = /\$\{[^}]+}/;

export const HtmlComponent: React.FC<ComponentRenderProps> = ({ component, editMode }) => {
  const { t } = useTranslation();
  const { row, message } = useDetailRow(component, editMode, SAMPLE_ROW);

  // Only the new split has a title; otherwise the old tiles would show the
  // HTML text twice - once as the heading and once as the content.
  const ownTemplate = component.properties?.html !== undefined;
  const template: string = (ownTemplate ? component.properties?.html : component.content) || '';
  const title = ownTemplate ? substituteVarsInTitle(resolveI18n(component.content, t), row) : '';

  // Row fields and page parameters are escaped as they are filled in: data never becomes markup.
  const content = substituteVarsHtml(resolveI18n(template, t), row);
  const separator = component.properties?.splitSeparator;

  // A template with placeholders that consists of nothing but markup got no values ("<span></span>").
  // Without this check the tile showed an empty paragraph skeleton instead of the message explaining why
  // there is nothing.
  const withoutValues = PLACEHOLDER.test(template) && content.replace(/<[^>]*>/g, '').trim() === '';

  const requestOptions = title ? (
    <div style={{ fontSize: '14px', fontWeight: 600, padding: '8px 10px', color: 'var(--apb-heading, #16181d)' }}>{title}</div>
  ) : null;

  const border = (kind: React.ReactNode) => (
    <div
      className={component.properties?.tone ? `apb-evidence apb-evidence-${component.properties.tone}` : undefined}
      style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'auto' }}
    >
      {requestOptions}
      {kind}
    </div>
  );

  const hintStyle: React.CSSProperties = {
    padding: requestOptions ? '0 10px 8px' : '10px',
    fontSize: '14px',
    color: 'var(--apb-muted, #656c7a)'
  };
  const contentStyle: React.CSSProperties = { padding: requestOptions ? '0 10px 8px' : '10px', fontSize: '14px' };

  if (!template) {
    return border(editMode ? <div style={hintStyle}>{t('html.noTemplate', { defaultValue: 'HTML tile: maintain the content in the properties' })}</div> : null);
  }

  if (withoutValues) {
    return border(message ? <div style={hintStyle}>{message}</div> : null);
  }

  if (separator && typeof separator === 'string' && separator.length > 0) {
    const entries = content
      .split(separator)
      .map(s => s.trim())
      .filter(Boolean);
    return border(
      <ul style={{ ...contentStyle, margin: 0, paddingLeft: '28px' }}>
        {entries.map((entry, i) => (
          <li key={i} dangerouslySetInnerHTML={{ __html: sanitizeHtml(entry) }} />
        ))}
      </ul>
    );
  }

  return border(<div style={contentStyle} dangerouslySetInnerHTML={{ __html: sanitizeHtml(content) }} />);
};
