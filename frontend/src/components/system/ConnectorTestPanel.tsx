import { text } from './connectorModel';
import type { Catalogue, TestResult } from './connectorModel';
import type { TFunc } from '../../utils/translateFunction';

type ConnectorTestPanelProps = {
  t: TFunc;
  busy: boolean;
  savedOps: Catalogue['operations'];
  chosenTest: Catalogue['operations'][number] | undefined;
  testOp: string;
  setTestOp: (value: string) => void;
  testParams: Record<string, string>;
  setTestParams: (value: Record<string, string>) => void;
  testResult: TestResult | null;
  setTestResult: (value: TestResult | null) => void;
  runTest: () => void;
};

/** Runs a saved read operation of the connector with test parameters and shows its first rows. */
export function ConnectorTestPanel({
  t,
  busy,
  savedOps,
  chosenTest,
  testOp,
  setTestOp,
  testParams,
  setTestParams,
  testResult,
  setTestResult,
  runTest
}: ConnectorTestPanelProps) {
  return (
    <>
      {savedOps.length > 0 && (
        <div aria-label={t('serviceIntegrations.test', { defaultValue: 'Test' })}>
          <h4>{t('serviceIntegrations.testTitle', { defaultValue: 'Test a read operation' })}</h4>
          <div className="apb-control-fields">
            <label>
              {t('componentProps.workflow.connector.operation', { defaultValue: 'Operation' })}
              <select
                value={testOp}
                disabled={busy}
                onChange={e => {
                  setTestOp(e.target.value);
                  setTestParams({});
                  setTestResult(null);
                }}
              >
                <option value="">{t('serviceIntegrations.choose', { defaultValue: 'Choose' })}</option>
                {savedOps.map(o => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            {chosenTest?.params.map(p => (
              <label key={p.name}>
                {p.label}
                {p.required ? ' *' : ''}
                <input value={testParams[p.name] || ''} disabled={busy} onChange={e => setTestParams({ ...testParams, [p.name]: e.target.value })} />
              </label>
            ))}
          </div>
          <button disabled={busy || !testOp} onClick={runTest}>
            {t('serviceIntegrations.test', { defaultValue: 'Test' })}
          </button>
          {testResult && (
            <div className="cx-table-card">
              <table className="cx-table">
                <caption className="sr-only">{t('serviceIntegrations.firstRows', { defaultValue: 'First rows' })}</caption>
                <thead>
                  <tr>
                    {testResult.columns.map(c => (
                      <th scope="col" key={c}>
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {testResult.rows.map((row, i) => (
                    <tr key={i}>
                      {testResult.columns.map(c => (
                        <td key={c}>{text(row[c])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {testResult && (
            <p className="apb-control-muted">
              {t('serviceIntegrations.rowCount', { defaultValue: '{{rows}} rows', rows: testResult.rows.length })}
              {testResult.hasMore ? `, ${t('serviceIntegrations.moreAvailable', { defaultValue: 'more available' })}` : ''}
            </p>
          )}
        </div>
      )}
    </>
  );
}
