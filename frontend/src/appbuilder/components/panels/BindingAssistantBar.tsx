import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Braces, Check, Copy, Search } from 'lucide-react';
import { useAppBuilderStore } from '../../store';
import { showNotification } from '../../utils/notification';

interface BindingChip {
  expression: string;
  group: 'Query' | 'Param' | 'Filter' | 'Context';
  preview: string;
}

const formatPreview = (value: unknown): string => {
  if (value === null || value === undefined) return 'empty';
  if (Array.isArray(value)) return `[${value.length} rows]`;
  if (typeof value === 'object') {
    const keys = Object.keys(value as Record<string, unknown>);
    return `{${keys.slice(0, 3).join(', ')}${keys.length > 3 ? ', …' : ''}}`;
  }
  const str = String(value);
  return str.length > 36 ? `${str.slice(0, 35)}…` : str;
};

/*
 * Live Binding Assistant Strip:
 * Surfaces every available {{queries.*}}, {{params.*}}, {{filters.*}}, and {{row.*}}
 * expression with its live evaluated value and 1-click copy into any inspector input.
 */
export const BindingAssistantBar: React.FC = () => {
  const { t } = useTranslation();
  const pageQueries = useAppBuilderStore((s: any) => s.pageQueries ?? {});
  const queryStates = useAppBuilderStore((s: any) => s.queryStates ?? {});
  const [filter, setFilter] = useState('');
  const [copiedExpr, setCopiedExpr] = useState<string | null>(null);

  const chips = useMemo<BindingChip[]>(() => {
    const out: BindingChip[] = [];

    // 1. Named page queries + first-row field hints
    for (const qName of Object.keys(pageQueries)) {
      const qs: any = queryStates[qName] ?? {};
      const rows = Array.isArray(qs?.data) ? qs.data : [];
      out.push({
        expression: `{{queries.${qName}.data}}`,
        group: 'Query',
        preview: `${rows.length} rows`
      });
      if (rows[0] && typeof rows[0] === 'object') {
        Object.keys(rows[0]).slice(0, 4).forEach((col) => {
          out.push({
            expression: `{{queries.${qName}.data[0].${col}}}`,
            group: 'Query',
            preview: formatPreview(rows[0][col])
          });
        });
      }
    }

    // 2. Live URL / route params
    const params: Record<string, unknown> =
      typeof window !== 'undefined' ? ((window as any).appBuilderPageParams || {}) : {};
    Object.entries(params).forEach(([k, v]) => {
      out.push({
        expression: `{{params.${k}}}`,
        group: 'Param',
        preview: formatPreview(v)
      });
    });

    // 3. Active runtime filters (Capisco runtime syntax: ${filter.<name>})
    const filters: Record<string, unknown> =
      typeof window !== 'undefined' ? ((window as any).appBuilderPageFilters || {}) : {};
    Object.entries(filters).forEach(([k, v]) => {
      out.push({
        expression: `\${filter.${k}}`,
        group: 'Filter',
        preview: formatPreview(v)
      });
    });

    // 4. Universal context bindings always valid in Capisco
    out.push(
      { expression: '{{user.username}}', group: 'Context', preview: 'Current user' },
      { expression: '{{selection.id}}', group: 'Context', preview: 'Selected row id' },
      { expression: '{{row.id}}', group: 'Context', preview: 'Repeated row field' }
    );

    const q = filter.trim().toLowerCase();
    if (!q) return out;
    return out.filter(
      (c) =>
        c.expression.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        c.preview.toLowerCase().includes(q)
    );
  }, [pageQueries, queryStates, filter]);

  const handleCopy = (expr: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(expr).catch(() => {});
    }
    setCopiedExpr(expr);
    showNotification(
      t('editor.bindingCopied', { defaultValue: 'Copied {{expr}} — paste into any property field', expr }),
      'info'
    );
    window.setTimeout(() => setCopiedExpr((cur) => (cur === expr ? null : cur)), 1400);
  };

  return (
    <div className="ab-bind-bar">
      <div className="ab-bind-head">
        <span className="ab-bind-title">
          <Braces size={12} />
          <span>{t('editor.bindingAssistant', { defaultValue: 'Live Bindings' })}</span>
        </span>
        <div className="ab-bind-search">
          <Search size={11} />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t('editor.filterBindings', {
              defaultValue: 'Filter {{bindings}}…',
              bindings: t('editor.bindings', { defaultValue: 'Bindings' })
            })}
          />
        </div>
      </div>
      <div className="ab-bind-chips">
        {chips.map((chip) => {
          const isCopied = copiedExpr === chip.expression;
          return (
            <button
              key={chip.expression}
              type="button"
              className="ab-bind-chip"
              data-copied={isCopied || undefined}
              onClick={() => handleCopy(chip.expression)}
              title={`${chip.group}: ${chip.preview} — Click to copy`}
            >
              <span className="ab-bind-expr">{chip.expression}</span>
              <span className="ab-bind-val">{chip.preview}</span>
              {isCopied ? <Check size={10} /> : <Copy size={10} />}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default BindingAssistantBar;
