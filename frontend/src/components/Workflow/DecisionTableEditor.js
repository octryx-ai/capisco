import React, { useMemo } from 'react';

const emptyCfg = {
  tableName: 'Decision Table',
  inputs: [],
  outputs: [],
  rules: []
};

const DecisionTableEditor = ({ node, onChange, availableVariables = [] }) => {
  // Use safe fallback config so hooks are never conditional
  const cfg = node?.data?.configuration || emptyCfg;

  const genId = () => `${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  const addInput = () => {
    const nextInput = { id: genId(), name: `input${(cfg.inputs?.length || 0) + 1}`, variable: '', operator: 'EQUALS', description: '' };
    const next = { ...cfg, inputs: [...(cfg.inputs || []), nextInput] };
    onChange({ configuration: next });
  };
  const addOutput = () => {
    const nextOutput = { id: genId(), name: `output${(cfg.outputs?.length || 0) + 1}`, variable: '', description: '' };
    const next = { ...cfg, outputs: [...(cfg.outputs || []), nextOutput] };
    onChange({ configuration: next });
  };
  const removeInput = idx => {
    const inputs = cfg.inputs || [];
    const removed = inputs[idx];
    const nextInputs = inputs.filter((_, i) => i !== idx);
    const nextRules = (cfg.rules || []).map(r => {
      const newConds = { ...(r.conditions || {}) };
      if (removed?.id) delete newConds[removed.id];
      return { ...r, conditions: newConds };
    });
    onChange({ configuration: { ...cfg, inputs: nextInputs, rules: nextRules } });
  };
  const removeOutput = idx => {
    const outputs = cfg.outputs || [];
    const removed = outputs[idx];
    const nextOutputs = outputs.filter((_, i) => i !== idx);
    const nextRules = (cfg.rules || []).map(r => {
      const newActs = { ...(r.actions || {}) };
      if (removed?.id) delete newActs[removed.id];
      return { ...r, actions: newActs };
    });
    onChange({ configuration: { ...cfg, outputs: nextOutputs, rules: nextRules } });
  };
  const addRule = () => {
    const conds = {};
    (cfg.inputs || []).forEach(inp => {
      if (inp?.id) conds[inp.id] = '';
    });
    const acts = {};
    (cfg.outputs || []).forEach(out => {
      if (out?.id) acts[out.id] = '';
    });
    const newRule = {
      id: genId(),
      name: `Rule ${(cfg.rules?.length || 0) + 1}`,
      conditions: conds,
      actions: acts,
      priority: (cfg.rules?.length || 0) + 1,
      enabled: true
    };
    const next = { ...cfg, rules: [...(cfg.rules || []), newRule] };
    onChange({ configuration: next });
  };
  const removeRule = idx => {
    const next = { ...cfg, rules: (cfg.rules || []).filter((_, i) => i !== idx) };
    onChange({ configuration: next });
  };

  const setTableName = v => onChange({ configuration: { ...cfg, tableName: v } });

  const setInputField = (idx, field, v) => {
    const next = { ...cfg, inputs: (cfg.inputs || []).map((f, i) => (i === idx ? { ...f, [field]: v } : f)) };
    onChange({ configuration: next });
  };
  const setOutputField = (idx, field, v) => {
    const next = { ...cfg, outputs: (cfg.outputs || []).map((f, i) => (i === idx ? { ...f, [field]: v } : f)) };
    onChange({ configuration: next });
  };
  const setRuleConditionByInputId = (rIdx, inputId, v) => {
    const rules = (cfg.rules || []).map((r, i) => {
      if (i !== rIdx) return r;
      const conds = { ...(r.conditions || {}) };
      conds[inputId] = v;
      return { ...r, conditions: conds };
    });
    onChange({ configuration: { ...cfg, rules } });
  };
  const setRuleActionByOutputId = (rIdx, outputId, v) => {
    const rules = (cfg.rules || []).map((r, i) => {
      if (i !== rIdx) return r;
      const acts = { ...(r.actions || {}) };
      acts[outputId] = v;
      return { ...r, actions: acts };
    });
    onChange({ configuration: { ...cfg, rules } });
  };
  const setRuleField = (rIdx, field, v) => {
    const rules = (cfg.rules || []).map((r, i) => (i === rIdx ? { ...r, [field]: v } : r));
    onChange({ configuration: { ...cfg, rules } });
  };

  const headerCols = useMemo(() => (cfg.inputs || []).map(i => i.name || 'in'), [cfg.inputs]);
  const outputCols = useMemo(() => (cfg.outputs || []).map(o => o.name || 'out'), [cfg.outputs]);

  // Optional: if no node, show a lightweight placeholder
  if (!node) return <div className="p-4 text-sm text-gray-600">No node selected</div>;

  return (
    <div className="p-4 h-full overflow-auto text-gray-900 dark:text-gray-100">
      <h3 className="text-lg font-semibold mb-3">Decision Table Editor</h3>
      <div className="space-y-4 max-w-full">
        <div className="max-w-2xl">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Table Name</label>
          <input type="text" value={cfg.tableName || ''} onChange={e => setTableName(e.target.value)} className="input w-full" placeholder="Decision Table" />
        </div>

        <div className="grid grid-cols-2 gap-6 max-w-4xl">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="font-medium">Inputs</div>
              <button onClick={addInput} className="btn-secondary btn-sm">
                Add Input
              </button>
            </div>
            <div className="space-y-2">
              {(cfg.inputs || []).map((inp, idx) => (
                <div key={inp.id || idx} className="grid grid-cols-5 gap-2 items-center">
                  <input
                    type="text"
                    value={inp.name || ''}
                    onChange={e => setInputField(idx, 'name', e.target.value)}
                    placeholder={`in${idx + 1}`}
                    className="input input-sm"
                  />
                  {Array.isArray(availableVariables) && availableVariables.length > 0 ? (
                    <select value={inp.variable || ''} onChange={e => setInputField(idx, 'variable', e.target.value)} className="input input-sm">
                      <option value="">(select variable)</option>
                      {availableVariables.map(v => {
                        const name = typeof v === 'string' ? v : v?.name || '';
                        return (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        );
                      })}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={inp.variable || ''}
                      onChange={e => setInputField(idx, 'variable', e.target.value)}
                      placeholder="variable"
                      className="input input-sm"
                    />
                  )}
                  <select value={inp.operator || 'EQUALS'} onChange={e => setInputField(idx, 'operator', e.target.value)} className="input input-sm">
                    <option value="EQUALS">Equals</option>
                    <option value="NOT_EQUALS">Not Equals</option>
                    <option value="GREATER_THAN">Greater Than</option>
                    <option value="LESS_THAN">Less Than</option>
                    <option value="GREATER_EQUAL">Greater or Equal</option>
                    <option value="LESS_EQUAL">Less or Equal</option>
                    <option value="CONTAINS">Contains</option>
                    <option value="IN">In List</option>
                  </select>
                  <input
                    type="text"
                    value={inp.description || ''}
                    onChange={e => setInputField(idx, 'description', e.target.value)}
                    placeholder="description"
                    className="input input-sm"
                  />
                  <button onClick={() => removeInput(idx)} className="btn-link-danger">
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="font-medium">Outputs</div>
              <button onClick={addOutput} className="btn-secondary btn-sm">
                Add Output
              </button>
            </div>
            <div className="space-y-2">
              {(cfg.outputs || []).map((out, idx) => (
                <div key={out.id || idx} className="grid grid-cols-4 gap-2 items-center">
                  <input
                    type="text"
                    value={out.name || ''}
                    onChange={e => setOutputField(idx, 'name', e.target.value)}
                    placeholder={`out${idx + 1}`}
                    className="input input-sm"
                  />
                  {Array.isArray(availableVariables) && availableVariables.length > 0 ? (
                    <select value={out.variable || ''} onChange={e => setOutputField(idx, 'variable', e.target.value)} className="input input-sm">
                      <option value="">(select variable)</option>
                      {availableVariables.map(v => {
                        const name = typeof v === 'string' ? v : v?.name || '';
                        return (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        );
                      })}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={out.variable || ''}
                      onChange={e => setOutputField(idx, 'variable', e.target.value)}
                      placeholder="variable"
                      className="input input-sm"
                    />
                  )}
                  <input
                    type="text"
                    value={out.description || ''}
                    onChange={e => setOutputField(idx, 'description', e.target.value)}
                    placeholder="description"
                    className="input input-sm"
                  />
                  <button onClick={() => removeOutput(idx)} className="btn-link-danger">
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="max-w-full">
          <div className="flex items-center justify-between mb-2">
            <div className="font-medium">Rules</div>
            <button onClick={addRule} className="btn-primary btn-sm">
              Add Rule
            </button>
          </div>
          <div className="overflow-auto border border-gray-200 dark:border-gray-700 rounded">
            <table className="min-w-[640px] w-full text-sm">
              <thead>
                <tr className="bg-gray-50 dark:bg-gray-800">
                  <th className="px-3 py-1.5 text-left text-gray-600 dark:text-gray-300">Rule</th>
                  {headerCols.map((h, i) => (
                    <th key={i} className="px-3 py-1.5 text-left text-gray-600 dark:text-gray-300">
                      {h}
                    </th>
                  ))}
                  {outputCols.map((h, i) => (
                    <th key={`o-${i}`} className="px-3 py-1.5 text-left text-gray-600 dark:text-gray-300">
                      {h}
                    </th>
                  ))}
                  <th className="px-3 py-1.5 text-left text-gray-600 dark:text-gray-300">Priority</th>
                  <th className="px-3 py-1.5 text-left text-gray-600 dark:text-gray-300">Enabled</th>
                  <th className="px-3 py-1.5" />
                </tr>
              </thead>
              <tbody>
                {(cfg.rules || []).map((r, ri) => (
                  <tr key={r.id || ri} className="odd:bg-white even:bg-gray-50 odd:dark:bg-gray-900 even:dark:bg-gray-800">
                    <td className="px-3 py-1.5">
                      <input
                        type="text"
                        value={r.name || `Rule ${ri + 1}`}
                        onChange={e => setRuleField(ri, 'name', e.target.value)}
                        className="input input-sm w-full"
                      />
                    </td>
                    {(cfg.inputs || []).map(inp => (
                      <td key={inp.id} className="px-3 py-1.5">
                        <input
                          type="text"
                          value={(r.conditions || {})[inp.id] || ''}
                          onChange={e => setRuleConditionByInputId(ri, inp.id, e.target.value)}
                          placeholder={'e.g. ${amount} > 100'}
                          className="input input-sm w-full font-mono"
                        />
                      </td>
                    ))}
                    {(cfg.outputs || []).map(out => (
                      <td key={out.id} className="px-3 py-1.5">
                        <input
                          type="text"
                          value={(r.actions || {})[out.id] || ''}
                          onChange={e => setRuleActionByOutputId(ri, out.id, e.target.value)}
                          placeholder={'e.g. APPROVED'}
                          className="input input-sm w-full"
                        />
                      </td>
                    ))}
                    <td className="px-3 py-1.5">
                      <input
                        type="number"
                        value={r.priority ?? ri + 1}
                        onChange={e => setRuleField(ri, 'priority', Number(e.target.value))}
                        className="input input-sm w-20"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input type="checkbox" checked={r.enabled !== false} onChange={e => setRuleField(ri, 'enabled', e.target.checked)} />
                    </td>
                    <td className="px-3 py-1.5">
                      <button onClick={() => removeRule(ri)} className="btn-link-danger">
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
                {(!cfg.rules || cfg.rules.length === 0) && (
                  <tr>
                    <td
                      colSpan={1 + (cfg.inputs?.length || 0) + (cfg.outputs?.length || 0) + 1}
                      className="px-4 py-2 text-center text-gray-500 dark:text-gray-400"
                    >
                      No rules yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div
            className="mt-2 text-xs text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 p-2 rounded
            max-w-4xl"
          >
            <div className="font-medium">Tips</div>
            <div>• Use operator + value per input (variable from workflow context).</div>
            <div>• Alternatively, leave variable empty and express full condition string in the rule cell.</div>
            <div>• Outputs are assigned when the first matching rule is found.</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DecisionTableEditor;
