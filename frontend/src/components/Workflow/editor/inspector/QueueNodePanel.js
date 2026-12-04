import React from 'react';
import { toast } from 'react-toastify';

export default function QueueNodePanel({ ctx }) {
  const { handleNodeChange, selectedNode, t } = ctx;
  return (
    <div className="space-y-3">
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Broker</label>
        <select
          value={selectedNode.data?.configuration?.brokerType || 'kafka'}
          onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, brokerType: e.target.value } })}
          className="input w-full"
        >
          <option value="kafka">Kafka (Topic)</option>
          <option value="activemq">ActiveMQ (Queue)</option>
          <option value="sqs">SQS (queue data source)</option>
        </select>
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">Topic / Queue *</label>
        <input
          type="text"
          value={selectedNode.data?.configuration?.destination || ''}
          onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, destination: e.target.value } })}
          placeholder={t('app.workflow.destinationPlaceholder', { defaultValue: 'e.g. orders' })}
          className="input w-full"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">
          {t('app.workflow.messageKeyLabel', {
            defaultValue: 'Message key (optional, Kafka only, ${var} placeholders allowed)'
          })}
        </label>
        <input
          type="text"
          value={selectedNode.data?.configuration?.messageKey || ''}
          onChange={e => handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, messageKey: e.target.value } })}
          className="input w-full"
        />
      </div>
      <div>
        <label className="block text-xs font-medium text-gray-600 mb-1">
          {t('app.workflow.payloadTemplateLabel', {
            defaultValue: 'Payload template (JSON, ${var} placeholders; empty = all variables)'
          })}
        </label>
        <textarea
          rows={4}
          defaultValue={selectedNode.data?.configuration?.payload ? JSON.stringify(selectedNode.data.configuration.payload, null, 2) : ''}
          onBlur={e => {
            let payload = null;
            const text = e.target.value.trim();
            if (text) {
              try {
                payload = JSON.parse(text);
              } catch (err) {
                toast.error(t('app.workflow.payloadNotJson', { defaultValue: 'The payload has to be valid JSON' }));
                return;
              }
            }
            handleNodeChange(selectedNode.id, { configuration: { ...selectedNode.data?.configuration, payload } });
          }}
          placeholder='{"customer": "${customer}", "amount": "${amount}"}'
          className="input w-full font-mono"
        />
      </div>
    </div>
  );
}
