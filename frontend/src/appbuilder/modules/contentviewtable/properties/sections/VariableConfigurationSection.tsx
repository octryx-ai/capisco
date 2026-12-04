import React, { useState } from 'react';
import { BarChart3, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PropSection } from '../../../../components/props';
import { FORMAT_KEYS } from '../../../../utils/formatProfiles';
import type { RowVariable, TableRow } from '../../types';
import { variablesSummary } from '../contentViewTableSummaries';
import { useMappingLists } from './variables/useMappingLists';
import { VariableEditor } from './variables/VariableEditor';

interface VariableConfigurationSectionProps {
  row: TableRow;
  availableVariables: string[];
  onUpdateVariables: (variables: RowVariable[]) => void;
}

/** Binding a shared format drops the local type and number settings it replaces (as before). */
export const bindFormatProfile = (variable: RowVariable, id: string): RowVariable => {
  const next = { ...variable, formatProfileId: id, formatting: { ...variable.formatting } };
  if (id) {
    delete (next as Partial<RowVariable>).valueType;
    FORMAT_KEYS.forEach(key => delete (next as any)[key]);
    delete next.formatting?.number;
  }
  return next;
};

/** The values a row shows, in order; several values are joined (see "Concatenation"). */
export const VariableConfigurationSection: React.FC<VariableConfigurationSectionProps> = ({ row, availableVariables, onUpdateVariables }) => {
  const { t } = useTranslation();
  const { lists, loading } = useMappingLists();
  const variables = row.variables || [];
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const isOpen = (variable: RowVariable) => toggled[variable.id] ?? variables.length <= 2;

  const update = (id: string, updates: Partial<RowVariable>) =>
    onUpdateVariables(variables.map(variable => (variable.id === id ? { ...variable, ...updates } : variable)));
  const move = (index: number, offset: -1 | 1) => {
    const target = index + offset;
    if (target < 0 || target >= variables.length) return;
    const next = [...variables];
    [next[index], next[target]] = [next[target], next[index]];
    onUpdateVariables(next);
  };
  const add = () => {
    const variable: RowVariable = { id: `var-${Date.now()}`, name: '', valueType: 'text' };
    setToggled(current => ({ ...current, [variable.id]: true }));
    onUpdateVariables([...variables, variable]);
  };

  return (
    <PropSection
      id="cvt.row.variables"
      defaultOpen
      icon={<BarChart3 />}
      title={t('variableConfiguration', { defaultValue: 'Variables' })}
      summary={variablesSummary(row, t as any)}
    >
      <div className="apb-list-editor">
        {variables.length === 0 && (
          <p className="apb-prop-field__hint">
            {t('props.contentViewTable.noVariablesYet', { defaultValue: 'No variables yet - add the column this row shows.' })}
          </p>
        )}
        {variables.map((variable, index) => (
          <VariableEditor
            key={variable.id}
            variable={variable}
            index={index}
            count={variables.length}
            open={isOpen(variable)}
            onToggle={() => setToggled(current => ({ ...current, [variable.id]: !isOpen(variable) }))}
            availableVariables={availableVariables}
            mappingLists={lists}
            loadingMappingLists={loading}
            onChange={updates => update(variable.id, updates)}
            onBindProfile={id => onUpdateVariables(variables.map(v => (v.id === variable.id ? bindFormatProfile(variable, id) : v)))}
            onMove={offset => move(index, offset)}
            onRemove={() => onUpdateVariables(variables.filter(v => v.id !== variable.id))}
          />
        ))}
        <div className="apb-list-editor__actions">
          <button type="button" className="apb-prop-button" onClick={add}>
            <Plus size={14} aria-hidden="true" /> {t('addVariable', { defaultValue: 'Add variable' })}
          </button>
        </div>
      </div>
    </PropSection>
  );
};
