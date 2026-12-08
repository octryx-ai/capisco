import { buildPayload } from '../buttonConfiguration';
import { initialRequestValues } from '../../aggrid/components/requestDialogFields';
import { setPageParam } from '../../../utils/pageParams';

describe('page parameters in a button workflow input', () => {
  beforeEach(() => setPageParam('dag', 'train_order_returns'));

  it('resolves the fixed payload against the page', () => {
    const payload = buildPayload({ additionalPayload: '{"dag":"${param.dag}","fixed":3}' } as any, null, { conf: '{}' });
    expect(payload).toEqual({ selectedRow: null, conf: '{}', dag: 'train_order_returns', fixed: 3 });
  });

  it('resolves request field defaults', () => {
    expect(initialRequestValues([{ name: 'dag', label: 'Pipeline', default: '${param.dag}' }])).toEqual({ dag: 'train_order_returns' });
  });
});
