import { pairsOf, toDraftOperation, toServerOperation } from '../connectorModel';

/** The operations editor keeps per-call headers, value types and the imported parameter details when saving. */
const imported = {
  id: 'create-order',
  kind: 'WRITE',
  method: 'POST',
  path: '/orders',
  headers: { 'Idempotency-Key': '{Idempotency_Key}' },
  params: [
    { name: 'Idempotency_Key', required: true, label: 'Idempotency_Key', maxLength: 64 },
    { name: 'amount', required: true, label: 'amount', type: 'number', minimum: 0.01, maxLength: 200 },
    { name: 'currency', required: false, label: 'currency', options: ['EUR', 'USD'], maxLength: 3 }
  ],
  body: { amount: '{amount}', currency: '{currency}' }
};

it('round-trips headers, value types and parameter details', () => {
  const draft = toDraftOperation(imported);
  expect(draft.paramTypes).toBe('amount=number');
  const saved = toServerOperation(draft);
  expect(saved.headers).toEqual({ 'Idempotency-Key': '{Idempotency_Key}' });
  expect(saved.params).toEqual([
    { name: 'Idempotency_Key', required: true, label: 'Idempotency_Key', maxLength: 64 },
    { name: 'amount', required: true, label: 'amount', type: 'number', minimum: 0.01, maxLength: 200 },
    { name: 'currency', required: false, label: 'currency', options: ['EUR', 'USD'], maxLength: 3 }
  ]);
});

it('applies the typed value-type lines when saving', () => {
  const draft = { ...toDraftOperation(imported), paramTypes: 'amount=integer\ncurrency=' };
  const params = toServerOperation(draft).params as Array<Record<string, unknown>>;
  expect(params.find(p => p.name === 'amount')?.type).toBe('integer');
  expect(params.find(p => p.name === 'currency')?.type).toBeUndefined();
  expect(pairsOf('a=1\nb')).toEqual([{ name: 'a', value: '1' }, { name: 'b', value: '' }]);
});
