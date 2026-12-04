import React from 'react';

/** Inspector fields of the loop node. */
export default function LoopNodePanel({ ctx }) {
  const {
    handleNodeChange, selectedNode
  } = ctx;
  return (
    <>
      {selectedNode.type === 'loopNode' && (
        <>
          {/* Loop Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Loop Type
            </label>
            <select
              value={selectedNode.data.configuration?.loopType || 'FOR_COUNT'}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  loopType: e.target.value
                }
              })}
              className="input w-full"
            >
              <option value="FOR_COUNT">For Count - Fixed number of iterations</option>
              <option value="FOR_EACH">For Each - Iterate over array/list</option>
              <option value="WHILE">While - Loop while condition is true</option>
              <option value="UNTIL">Until - Loop until condition becomes true</option>
              <option value="FOR_RANGE">For Range - Loop from start to end</option>
            </select>
          </div>

          {/* Iteration Variable Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Iteration Variable Name
            </label>
            <input
              type="text"
              value={selectedNode.data.configuration?.iterationVariable || 'i'}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  iterationVariable: e.target.value
                }
              })}
              placeholder="e.g. i, index, counter"
              className="input w-full"
            />
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Variable name accessible in loop body (e.g. ${'{i}'})
            </div>
          </div>

          {/* Loop Type Specific Configuration */}
          {selectedNode.data.configuration?.loopType === 'FOR_COUNT' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Count *
              </label>
              <input
                type="number"
                min="1"
                value={selectedNode.data.configuration?.count || 1}
                onChange={(e) => handleNodeChange(selectedNode.id, {
                  configuration: {
                    ...selectedNode.data.configuration,
                    count: parseInt(e.target.value) || 1
                  }
                })}
                className="input w-full"
              />
              <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Number of times to execute the loop
              </div>
            </div>
          )}

          {selectedNode.data.configuration?.loopType === 'FOR_EACH' && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Array Variable *
                </label>
                <input
                  type="text"
                  value={selectedNode.data.configuration?.arrayVariable || ''}
                  onChange={(e) => handleNodeChange(selectedNode.id, {
                    configuration: {
                      ...selectedNode.data.configuration,
                      arrayVariable: e.target.value
                    }
                  })}
                  placeholder="e.g. users, items, ${workflow.data}"
                  className="input w-full"
                />
                <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Variable containing array/list to iterate over
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Item Variable Name
                </label>
                <input
                  type="text"
                  value={selectedNode.data.configuration?.itemVariable || 'item'}
                  onChange={(e) => handleNodeChange(selectedNode.id, {
                    configuration: {
                      ...selectedNode.data.configuration,
                      itemVariable: e.target.value
                    }
                  })}
                  placeholder="e.g. item, user, element"
                  className="input w-full"
                />
                <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Variable name for current item (e.g. ${'{item}'})
                </div>
              </div>
            </>
          )}

          {(selectedNode.data.configuration?.loopType === 'WHILE' || selectedNode.data.configuration?.loopType === 'UNTIL') && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Condition *
              </label>
              <textarea
                value={selectedNode.data.configuration?.condition || ''}
                onChange={(e) => handleNodeChange(selectedNode.id, {
                  configuration: {
                    ...selectedNode.data.configuration,
                    condition: e.target.value
                  }
                })}
                rows={3}
                placeholder="e.g. ${counter} < 10, ${status} == 'pending'"
                className="input w-full"
              />
              <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Condition expression using variables: {'${variable} operator value'}
              </div>
            </div>
          )}

          {selectedNode.data.configuration?.loopType === 'FOR_RANGE' && (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Start *
                </label>
                <input
                  type="number"
                  value={selectedNode.data.configuration?.start ?? 0}
                  onChange={(e) => handleNodeChange(selectedNode.id, {
                    configuration: {
                      ...selectedNode.data.configuration,
                      start: parseInt(e.target.value) || 0
                    }
                  })}
                  className="input w-full"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  End *
                </label>
                <input
                  type="number"
                  value={selectedNode.data.configuration?.end ?? 10}
                  onChange={(e) => handleNodeChange(selectedNode.id, {
                    configuration: {
                      ...selectedNode.data.configuration,
                      end: parseInt(e.target.value) || 10
                    }
                  })}
                  className="input w-full"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Step
                </label>
                <input
                  type="number"
                  min="1"
                  value={selectedNode.data.configuration?.step || 1}
                  onChange={(e) => handleNodeChange(selectedNode.id, {
                    configuration: {
                      ...selectedNode.data.configuration,
                      step: parseInt(e.target.value) || 1
                    }
                  })}
                  className="input w-full"
                />
              </div>
            </div>
          )}

          {/* Max Iterations (Safety Limit) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Max Iterations (Safety Limit)
            </label>
            <input
              type="number"
              min="1"
              max="10000"
              value={selectedNode.data.configuration?.maxIterations || 1000}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  maxIterations: parseInt(e.target.value) || 1000
                }
              })}
              className="input w-full"
            />
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Maximum number of iterations to prevent infinite loops
            </div>
          </div>

          {/* Timeout */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Timeout (seconds)
            </label>
            <input
              type="number"
              min="1"
              max="3600"
              value={selectedNode.data.configuration?.timeoutSeconds || 300}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  timeoutSeconds: parseInt(e.target.value) || 300
                }
              })}
              className="input w-full"
            />
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Maximum execution time for the entire loop
            </div>
          </div>

          {/* Break Condition (Optional) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Break Condition (Optional)
            </label>
            <textarea
              value={selectedNode.data.configuration?.breakCondition || ''}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  breakCondition: e.target.value
                }
              })}
              rows={2}
              placeholder="e.g. ${error} == true, ${found} == 'target'"
              className="input w-full"
            />
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Additional condition to break out of the loop early
            </div>
          </div>

          {/* Variables Information Panel */}
          <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-md">
            <h4 className="text-sm font-medium text-blue-800 dark:text-blue-200 mb-2">
              Output Variables
            </h4>
            <div className="text-xs text-blue-800 dark:text-blue-200 font-mono space-y-1">
              <div><span className="font-semibold">loopIndex:</span> Current iteration (0-based)</div>
              <div><span className="font-semibold">loopIteration:</span> Current iteration (1-based)</div>
              <div><span className="font-semibold">loopCompleted:</span> true if completed normally</div>
              <div><span className="font-semibold">loopBroken:</span> true if broken by condition</div>
              <div><span className="font-semibold">totalIterations:</span> Total executed iterations</div>
              {selectedNode.data.configuration?.loopType === 'FOR_EACH' && (
                <div><span className="font-semibold">loopItem:</span> Current item</div>
              )}
              {selectedNode.data.configuration?.loopType === 'FOR_RANGE' && (
                <div><span className="font-semibold">rangeValue:</span> Current range value</div>
              )}
              <div><span className="font-semibold">{selectedNode.data.configuration?.iterationVariable || 'i'}:</span> Loop variable</div>
            </div>
            <div className="text-xs text-blue-800 dark:text-blue-200 mt-2">
              These variables can be used in loop body and subsequent nodes
            </div>
          </div>

          {/* Loop Structure Info */}
          <div className="mt-4 p-3 bg-gray-50 dark:bg-gray-800 rounded-md">
            <h4 className="text-sm font-medium text-gray-800 dark:text-gray-200 mb-2">
              Loop Structure
            </h4>
            <div className="text-xs text-gray-700 dark:text-gray-300 space-y-1">
              <div><span className="font-semibold">Loop Body (Left Handle):</span> Connect to nodes that should repeat</div>
              <div><span className="font-semibold">Continue (Bottom Handle):</span> Connect to nodes after loop completes</div>
            </div>
          </div>
        </>
      )}
    </>
  );
}
