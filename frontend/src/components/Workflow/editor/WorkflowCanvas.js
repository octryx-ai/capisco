import React from 'react';
import ReactFlow, { Background, Controls, MiniMap, addEdge } from 'reactflow';
import { ChevronLeft, X } from 'lucide-react';
import ExpressionEditor from '../ExpressionEditor';
import TransformEditor from '../TransformEditor';
import AggregatorEditor from '../AggregatorEditor';
import FunctionEditor from '../FunctionEditor';
import JoinEditor from '../JoinEditor';
import ValidationEditor from '../ValidationEditor';
import DecisionTableEditor from '../DecisionTableEditor';
import { nodeTypes, edgeTypes, defaultEdgeOptions } from './flowConfig';

/** The graph canvas with the full-size sub-editors and the execution overview drawer. */
export default function WorkflowCanvas({ ctx }) {
  const {
    reactFlowWrapper,
    activeTab,
    setActiveTab,
    nodes,
    edges,
    setEdges,
    onNodesChange,
    onEdgesChange,
    setReactFlowInstance,
    onDrop,
    onDragOver,
    onNodeClick,
    onEdgeClick,
    handleNodeChange,
    simVarsJson,
    showTestPanel,
    setShowTestPanel,
    lastPerf,
    lastExecPath,
    expandedExec,
    setExpandedExec
  } = ctx;
  return (
    <div className="wf-canvas" ref={reactFlowWrapper}>
      {activeTab !== 'graph' && (
        <div className="wf-subeditor-bar absolute top-0 left-0 right-0 z-20">
          <div className="flex items-center gap-2">
            <button type="button" className="wf-btn" onClick={() => setActiveTab('graph')}>
              <ChevronLeft size={13} /> Graph
            </button>
            <span>
              {activeTab.startsWith('expr:') && 'Expression Editor'}
              {activeTab.startsWith('decision:') && 'Decision Table Editor'}
              {activeTab.startsWith('transform:') && 'Transform Editor'}
              {activeTab.startsWith('aggregator:') && 'Aggregator Editor'}
              {activeTab.startsWith('function:') && 'Function Editor'}
              {activeTab.startsWith('join:') && 'Join Editor'}
              {activeTab.startsWith('validation:') && 'Validation Editor'}
            </span>
          </div>
        </div>
      )}
      <div className={activeTab !== 'graph' ? 'pt-9 h-full' : 'h-full'}>
        <ReactFlow
          style={{ width: '100%', height: '100%' }}
          edgeTypes={edgeTypes}
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={params =>
            setEdges(eds => addEdge({ ...params, type: 'customDeleteEdge', data: { onDeleteEdge: id => setEdges(es => es.filter(e => e.id !== id)) } }, eds))
          }
          onInit={setReactFlowInstance}
          nodeTypes={nodeTypes}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onNodeClick={onNodeClick}
          onEdgeClick={onEdgeClick}
          defaultEdgeOptions={defaultEdgeOptions}
          proOptions={{ hideAttribution: true }}
          fitView
          fitViewOptions={{ padding: 0.25 }}
        >
          <Controls showInteractive={false} />
          <MiniMap
            style={{ width: 160, height: 104, background: 'var(--apb-surface)', border: '1px solid var(--apb-border)' }}
            nodeColor="var(--apb-border)"
            nodeStrokeColor="var(--apb-muted)"
            maskColor="rgba(16,24,40,.12)"
            pannable
            zoomable
          />
          <Background gap={16} size={1.25} color="var(--wf-canvas-dot)" />
        </ReactFlow>
      </div>
      {activeTab !== 'graph' && activeTab.startsWith('expr:') && (
        <div className="absolute inset-0 bg-white/95 dark:bg-gray-900/95">
          <ExpressionEditor
            node={nodes.find(n => n.id === activeTab.replace('expr:', ''))}
            onChange={partial => {
              const nodeId = activeTab.replace('expr:', '');
              handleNodeChange(nodeId, partial);
            }}
          />
          <div className="absolute top-2 right-2">
            <button className="btn-secondary" onClick={() => setActiveTab('graph')}>
              Close Editor
            </button>
          </div>
        </div>
      )}
      {activeTab !== 'graph' && activeTab.startsWith('transform:') && (
        <div className="absolute inset-0 bg-white/95 dark:bg-gray-900/95">
          {(() => {
            let varNames = [];
            try {
              const parsed = JSON.parse(simVarsJson || '{}');
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) varNames = Object.keys(parsed);
            } catch {}
            return (
              <TransformEditor
                node={nodes.find(n => n.id === activeTab.replace('transform:', ''))}
                onChange={partial => {
                  const nodeId = activeTab.replace('transform:', '');
                  handleNodeChange(nodeId, partial);
                }}
                availableVariables={varNames}
              />
            );
          })()}
          <div className="absolute top-2 right-2">
            <button className="btn-secondary" onClick={() => setActiveTab('graph')}>
              Close Editor
            </button>
          </div>
        </div>
      )}
      {activeTab !== 'graph' && activeTab.startsWith('decision:') && (
        <div className="absolute inset-0 bg-white/95 dark:bg-gray-900/95">
          {(() => {
            let varNames = [];
            try {
              const parsed = JSON.parse(simVarsJson || '{}');
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                varNames = Object.keys(parsed);
              }
            } catch (e) {
              varNames = [];
            }
            return (
              <DecisionTableEditor
                node={nodes.find(n => n.id === activeTab.replace('decision:', ''))}
                onChange={partial => {
                  const nodeId = activeTab.replace('decision:', '');
                  handleNodeChange(nodeId, partial);
                }}
                availableVariables={varNames}
              />
            );
          })()}
          <div className="absolute top-2 right-2">
            <button className="btn-secondary" onClick={() => setActiveTab('graph')}>
              Close Editor
            </button>
          </div>
        </div>
      )}
      {activeTab !== 'graph' && activeTab.startsWith('aggregator:') && (
        <div className="absolute inset-0 bg-white/95 dark:bg-gray-900/95">
          <AggregatorEditor
            node={nodes.find(n => n.id === activeTab.replace('aggregator:', ''))}
            onChange={partial => {
              const nodeId = activeTab.replace('aggregator:', '');
              handleNodeChange(nodeId, partial);
            }}
          />
          <div className="absolute top-2 right-2">
            <button className="btn-secondary" onClick={() => setActiveTab('graph')}>
              Close Editor
            </button>
          </div>
        </div>
      )}
      {activeTab !== 'graph' && activeTab.startsWith('function:') && (
        <div className="absolute inset-0 bg-white/95 dark:bg-gray-900/95">
          {(() => {
            let varNames = [];
            try {
              const parsed = JSON.parse(simVarsJson || '{}');
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) varNames = Object.keys(parsed);
            } catch {}
            return (
              <FunctionEditor
                node={nodes.find(n => n.id === activeTab.replace('function:', ''))}
                onChange={partial => {
                  const nodeId = activeTab.replace('function:', '');
                  handleNodeChange(nodeId, partial);
                }}
                availableVariables={varNames}
              />
            );
          })()}
          <div className="absolute top-2 right-2">
            <button className="btn-secondary" onClick={() => setActiveTab('graph')}>
              Close Editor
            </button>
          </div>
        </div>
      )}
      {activeTab !== 'graph' && activeTab.startsWith('join:') && (
        <div className="absolute inset-0 bg-white/95 dark:bg-gray-900/95">
          <JoinEditor
            node={nodes.find(n => n.id === activeTab.replace('join:', ''))}
            onChange={partial => {
              const nodeId = activeTab.replace('join:', '');
              handleNodeChange(nodeId, partial);
            }}
          />
          <div className="absolute top-2 right-2">
            <button className="btn-secondary" onClick={() => setActiveTab('graph')}>
              Close Editor
            </button>
          </div>
        </div>
      )}
      {activeTab !== 'graph' && activeTab.startsWith('validation:') && (
        <div className="absolute inset-0 bg-white/95 dark:bg-gray-900/95">
          {(() => {
            let varNames = [];
            try {
              const parsed = JSON.parse(simVarsJson || '{}');
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) varNames = Object.keys(parsed);
            } catch {}
            return (
              <ValidationEditor
                node={nodes.find(n => n.id === activeTab.replace('validation:', ''))}
                onChange={partial => {
                  const nodeId = activeTab.replace('validation:', '');
                  handleNodeChange(nodeId, partial);
                }}
                availableVariables={varNames}
              />
            );
          })()}
          <div className="absolute top-2 right-2">
            <button className="btn-secondary" onClick={() => setActiveTab('graph')}>
              Close Editor
            </button>
          </div>
        </div>
      )}

      {showTestPanel && (
        <div className="wf-exec-drawer">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--apb-heading)' }}>
              Execution Overview
            </div>
            <div className="text-xs" style={{ color: 'var(--apb-muted)' }}>
              {lastPerf ? `Total: ${lastPerf.totalTime} ms · Nodes: ${lastPerf.nodesExecuted}` : ''}
            </div>
            <button type="button" className="wf-btn wf-btn--icon" onClick={() => setShowTestPanel(false)}>
              <X size={13} />
            </button>
          </div>
          <div className="max-h-56 overflow-auto border rounded bg-gray-50">
            {lastExecPath && lastExecPath.length > 0 ? (
              <ul className="text-xs divide-y divide-gray-200">
                {lastExecPath
                  .filter(step => step.status !== 'running')
                  .map((step, idx) => (
                    <li key={idx} className="p-2">
                      <div className="flex items-center justify-between">
                        <div className={`font-medium ${step.error || step.status === 'error' ? 'text-red-700' : 'text-gray-800'}`}>
                          {step.error || step.status === 'error' ? '✗' : '✓'} {step.nodeType}: {step.nodeId}
                          {step.nextHandles && step.nextHandles.length > 0 && (
                            <span className="ml-2 bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded text-[11px] font-medium">
                              → {step.nextHandles.join(', ')}
                            </span>
                          )}
                        </div>
                        <button className="btn-icon" onClick={() => setExpandedExec(prev => ({ ...prev, [idx]: !prev[idx] }))}>
                          {expandedExec[idx] ? 'Hide' : 'Details'}
                        </button>
                      </div>
                      <div className="text-gray-600 mt-1">{step.message || step.status || (step.error ? 'Error' : 'Success')}</div>
                      {expandedExec[idx] && <pre className="mt-2 p-2 bg-white border rounded whitespace-pre-wrap">{JSON.stringify(step, null, 2)}</pre>}
                    </li>
                  ))}
              </ul>
            ) : (
              <div className="text-gray-500 dark:text-gray-400 text-xs italic p-3">No execution data yet. Run "Test Workflow" to populate results.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
