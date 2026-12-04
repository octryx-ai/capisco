import React from 'react';
import { useTranslation } from 'react-i18next';
import { Languages } from 'lucide-react';
import HelpContent from './HelpContent';

/**
 * One help page as a reader sees it - in the panel, on its own page and in the
 * editor's preview. One component for all three, so a preview cannot lie.
 */
export default function HelpDocumentView({ title, html, fallbackLanguage, onOpenHelp, onNavigate, titleId, level = 'h3' }: {
  title: string; html: string; fallbackLanguage?: string | null; onOpenHelp?: (slug: string) => void; onNavigate?: () => void;
  titleId?: string; level?: 'h1' | 'h3';
}) {
  const { t } = useTranslation();
  const Heading = level;
  return (
    <article>
      {fallbackLanguage && (
        <p className="flex items-center gap-2" data-testid="help-fallback"
           style={{ fontSize: 'var(--apb-text-label)', color: 'var(--apb-muted)', marginBottom: 'var(--apb-space-group)' }}>
          <Languages className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
          {t('help.notAvailableIn', { defaultValue: 'Not yet available in {{language}}', language: fallbackLanguage })}
        </p>
      )}
      <Heading id={titleId} style={{
        fontSize: level === 'h1' ? 'var(--apb-text-page)' : 'var(--apb-text-group)',
        fontWeight: 600, color: 'var(--apb-heading)', letterSpacing: '-.012em', lineHeight: 1.25,
        marginBottom: 'var(--apb-space-block)',
      }}>
        {title}
      </Heading>
      <HelpContent html={html} onOpenHelp={onOpenHelp} onNavigate={onNavigate} />
    </article>
  );
}
