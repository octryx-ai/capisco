import React from 'react';

export default function TimerNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode } = ctx;
  return (
    <>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Timer Mode
        </label>
        <div className="space-y-3">
          {/* Timer Mode Selection */}
          <div className="flex space-x-4">
            <label className="flex items-center">
              <input
                type="radio"
                name="timerMode"
                value="delay"
                checked={selectedNode.data.configuration?.timerMode === 'delay' || !selectedNode.data.configuration?.timerMode}
                onChange={(e) => handleNodeChange(selectedNode.id, {
                  configuration: {
                    ...selectedNode.data.configuration,
                    timerMode: e.target.value
                  }
                })}
                className="mr-2"
              />
              <span className="text-sm">Delay</span>
            </label>
            <label className="flex items-center">
              <input
                type="radio"
                name="timerMode"
                value="schedule"
                checked={selectedNode.data.configuration?.timerMode === 'schedule'}
                onChange={(e) => handleNodeChange(selectedNode.id, {
                  configuration: {
                    ...selectedNode.data.configuration,
                    timerMode: e.target.value
                  }
                })}
                className="mr-2"
              />
              <span className="text-sm">Schedule</span>
            </label>
          </div>
        </div>
      </div>

      {/* Delay Mode Configuration */}
      {(selectedNode.data.configuration?.timerMode === 'delay' || !selectedNode.data.configuration?.timerMode) && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Delay Duration
          </label>
          <div className="flex space-x-2">
            <input
              type="number"
              min="1"
              value={selectedNode.data.configuration?.delayAmount || 1}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  delayAmount: parseInt(e.target.value) || 1
                }
              })}
              className="input flex-1"
              placeholder="Duration"
            />
            <select
              value={selectedNode.data.configuration?.delayUnit || 'minutes'}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  delayUnit: e.target.value
                }
              })}
              className="input"
            >
              <option value="seconds">Seconds</option>
              <option value="minutes">Minutes</option>
              <option value="hours">Hours</option>
              <option value="days">Days</option>
            </select>
          </div>
          <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Pauses workflow execution for the specified duration
          </div>
        </div>
      )}

      {/* Schedule Mode Configuration */}
      {selectedNode.data.configuration?.timerMode === 'schedule' && (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Schedule Type
            </label>
            <select
              value={selectedNode.data.configuration?.scheduleType || 'delay'}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  scheduleType: e.target.value
                }
              })}
              className="input w-full"
            >
              <option value="delay">After Delay</option>
              <option value="daily">Daily at Time</option>
              <option value="specific_time">Specific DateTime</option>
            </select>
          </div>

          {/* Delay Schedule Configuration */}
          {(selectedNode.data.configuration?.scheduleType === 'delay' || !selectedNode.data.configuration?.scheduleType) && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Execute After
              </label>
              <div className="flex space-x-2">
                <input
                  type="number"
                  min="1"
                  value={selectedNode.data.configuration?.delayAmount || 1}
                  onChange={(e) => handleNodeChange(selectedNode.id, {
                    configuration: {
                      ...selectedNode.data.configuration,
                      delayAmount: parseInt(e.target.value) || 1
                    }
                  })}
                  className="input flex-1"
                  placeholder="Amount"
                />
                <select
                  value={selectedNode.data.configuration?.delayUnit || 'minutes'}
                  onChange={(e) => handleNodeChange(selectedNode.id, {
                    configuration: {
                      ...selectedNode.data.configuration,
                      delayUnit: e.target.value
                    }
                  })}
                  className="input"
                >
                  <option value="minutes">Minutes</option>
                  <option value="hours">Hours</option>
                  <option value="days">Days</option>
                </select>
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Workflow will be queued and executed after this delay
              </div>
            </div>
          )}

          {/* Daily Schedule Configuration */}
          {selectedNode.data.configuration?.scheduleType === 'daily' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Daily Execution Time
              </label>
              <input
                type="time"
                value={selectedNode.data.configuration?.dailyTime || '14:00'}
                onChange={(e) => handleNodeChange(selectedNode.id, {
                  configuration: {
                    ...selectedNode.data.configuration,
                    dailyTime: e.target.value
                  }
                })}
                className="input w-full"
              />
              <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Workflow will execute daily at this time
              </div>
            </div>
          )}

          {/* Specific Time Configuration */}
          {selectedNode.data.configuration?.scheduleType === 'specific_time' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Execution DateTime
              </label>
              <input
                type="datetime-local"
                value={selectedNode.data.configuration?.specificTime || ''}
                onChange={(e) => handleNodeChange(selectedNode.id, {
                  configuration: {
                    ...selectedNode.data.configuration,
                    specificTime: e.target.value
                  }
                })}
                className="input w-full"
              />
              <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Workflow will execute at this specific date and time
              </div>
            </div>
          )}

          {/* Priority Configuration */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Priority
            </label>
            <div className="flex items-center space-x-4">
              <input
                type="range"
                min="1"
                max="10"
                value={selectedNode.data.configuration?.priority || 5}
                onChange={(e) => handleNodeChange(selectedNode.id, {
                  configuration: {
                    ...selectedNode.data.configuration,
                    priority: parseInt(e.target.value)
                  }
                })}
                className="flex-1"
              />
              <span className="text-sm font-mono bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded">
                {selectedNode.data.configuration?.priority || 5}/10
              </span>
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Higher priority jobs are executed first (10 = highest)
            </div>
          </div>

          {/* Max Retries */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Max Retries
            </label>
            <input
              type="number"
              min="0"
              max="10"
              value={selectedNode.data.configuration?.maxRetries || 3}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  maxRetries: parseInt(e.target.value) || 3
                }
              })}
              className="input w-full"
              placeholder="Max retries on failure"
            />
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Number of retries if job execution fails
            </div>
          </div>

          {/* Timeout */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Timeout (minutes)
            </label>
            <input
              type="number"
              min="1"
              value={selectedNode.data.configuration?.timeoutMinutes || 1440}
              onChange={(e) => handleNodeChange(selectedNode.id, {
                configuration: {
                  ...selectedNode.data.configuration,
                  timeoutMinutes: parseInt(e.target.value) || 1440
                }
              })}
              className="input w-full"
              placeholder="Timeout in minutes"
            />
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Job will be cancelled after this timeout (default: 24 hours)
            </div>
          </div>
        </>
      )}
    </>
  );
}
