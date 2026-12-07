import React from 'react';

/**
 * Inspector fields of the loop node. The keys are the ones the engine reads (IterationNodes.loop): collection,
 * rangeStart/rangeEnd/rangeStep, count, condition, breakCondition, iterationVariable, itemVariable, maxIterations.
 */
export default function LoopNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode, translate } = ctx;
  const t = (key, fallback) => (translate ? translate(key, fallback) : fallback);
  const config = selectedNode.data.configuration || {};
  const loopType = config.loopType || 'FOR_COUNT';
  const set = patch => handleNodeChange(selectedNode.id, { configuration: { ...config, ...patch } });
  const field = (key, label, input, help) => (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor={`loop-${key}`}>{label}</label>
      {input}
      {help && <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{help}</div>}
    </div>
  );
  const number = (key, fallback, min) => (
    <input id={`loop-${key}`} type="number" min={min} className="input w-full"
      value={config[key] ?? config[{ rangeStart: 'start', rangeEnd: 'end', rangeStep: 'step' }[key]] ?? fallback}
      onChange={e => set({ [key]: e.target.value === '' ? fallback : Number(e.target.value) })} />
  );
  const text = (key, placeholder, rows) => rows
    ? <textarea id={`loop-${key}`} rows={rows} className="input w-full" placeholder={placeholder}
        value={config[key] || ''} onChange={e => set({ [key]: e.target.value })} />
    : <input id={`loop-${key}`} type="text" className="input w-full" placeholder={placeholder}
        value={config[key] ?? (key === 'collection' ? config.arrayVariable || '' : '')}
        onChange={e => set({ [key]: e.target.value })} />;

  return (
    <>
      {field('loopType', t('componentProps.workflow.node.loop.type', 'Loop type'),
        <select id="loop-loopType" className="input w-full" value={loopType} onChange={e => set({ loopType: e.target.value })}>
          <option value="FOR_COUNT">{t('componentProps.workflow.node.loop.type.count', 'A fixed number of times')}</option>
          <option value="FOR_EACH">{t('componentProps.workflow.node.loop.type.each', 'For each item of a list')}</option>
          <option value="FOR_RANGE">{t('componentProps.workflow.node.loop.type.range', 'For each number from start to end')}</option>
          <option value="WHILE">{t('componentProps.workflow.node.loop.type.while', 'While a condition is true')}</option>
          <option value="UNTIL">{t('componentProps.workflow.node.loop.type.until', 'Until a condition becomes true')}</option>
        </select>)}

      {loopType === 'FOR_COUNT' && field('count', t('componentProps.workflow.node.loop.count', 'Number of times'), number('count', 1, 1))}

      {loopType === 'FOR_EACH' && (
        <>
          {field('collection', t('componentProps.workflow.node.loop.collection', 'List'), text('collection', 'orders  or  ${load_orders.data}'),
            t('componentProps.workflow.node.loop.collection.help', 'A variable that holds a list, or a ${...} path to one (e.g. the rows of a data query).'))}
          {field('itemVariable', t('componentProps.workflow.node.loop.item', 'Name of the current item'), text('itemVariable', 'item'),
            t('componentProps.workflow.node.loop.item.help', 'Inside the loop the current item is "item", and also this name if you give one.'))}
        </>
      )}

      {loopType === 'FOR_RANGE' && (
        <div className="grid grid-cols-3 gap-3">
          {field('rangeStart', t('componentProps.workflow.node.loop.start', 'Start'), number('rangeStart', 0))}
          {field('rangeEnd', t('componentProps.workflow.node.loop.end', 'End (included)'), number('rangeEnd', 10))}
          {field('rangeStep', t('componentProps.workflow.node.loop.step', 'Step'), number('rangeStep', 1, 1))}
        </div>
      )}

      {(loopType === 'WHILE' || loopType === 'UNTIL') && field('condition', t('componentProps.workflow.node.loop.condition', 'Condition'),
        text('condition', 'attempts < 3', 3),
        t('componentProps.workflow.node.loop.condition.help', 'JavaScript with the run\'s variables, e.g. attempts < 3 or check.data[0].status === "open".'))}

      {field('iterationVariable', t('componentProps.workflow.node.loop.index', 'Name of the counter'), text('iterationVariable', 'i'),
        t('componentProps.workflow.node.loop.index.help', 'Counts from 0 inside the loop; loopIndex holds the same number.'))}

      {field('maxIterations', t('componentProps.workflow.node.loop.max', 'At most this many rounds'), number('maxIterations', 1000, 1),
        t('componentProps.workflow.node.loop.max.help', 'A safety limit; a loop never runs more often.'))}

      {field('breakCondition', t('componentProps.workflow.node.loop.break', 'Stop early when (optional)'), text('breakCondition', 'found === true', 2),
        t('componentProps.workflow.node.loop.break.help', 'JavaScript, checked after each round.'))}

      <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-md text-xs text-blue-800 dark:text-blue-200">
        <div className="font-medium mb-1">{t('componentProps.workflow.node.loop.vars', 'Variables')}</div>
        <div className="font-mono space-y-1">
          <div>{config.iterationVariable || 'i'}, loopIndex: {t('componentProps.workflow.node.loop.vars.index', 'the round, from 0')}</div>
          {(loopType === 'FOR_EACH' || loopType === 'FOR_RANGE') && (
            <div>item, currentItem{config.itemVariable && config.itemVariable !== 'item' ? `, ${config.itemVariable}` : ''}: {t('componentProps.workflow.node.loop.vars.item', 'the current item or number')}</div>
          )}
          <div>loopResults: {t('componentProps.workflow.node.loop.vars.results', 'what each round changed, after the loop')}</div>
        </div>
        <div className="mt-2">{t('componentProps.workflow.node.loop.handles', 'Connect the steps to repeat to the "loop body" handle, the next step after the loop to "continue". Approvals and timers cannot run inside a loop.')}</div>
      </div>
    </>
  );
}
