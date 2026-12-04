import { formatTimelineText } from './FormattedTimelineText';
vi.mock('../contentviewtable/contentViewTablePresentation', () => ({
  formatValue: async (value: string, config: any) =>
    config.mappingListId === '17' ? 'Existing action' : config.valueType === 'number' ? Number(value).toFixed(config.formatting.number.decimals) : value
}));
vi.mock('../../services/mappingListCache', () => ({ loadMappingItems: async () => [{ sourceValue: '978', sourceValues: ['EUR'], isActive: true }] }));
it('formats amounts and mapped action from the existing references without inferring new meanings', async () => {
  const result = await formatTimelineText(
    { amount: 40.39, currency: 978, action: 11 },
    [
      { field: 'amount', type: 'number', decimals: 2, suffixField: 'currency', suffixMappingListId: '23', suffixCode: true },
      { field: 'action', mappingListId: '17', label: 'Action' }
    ],
    key => key
  );
  expect(result).toBe('40.39 EUR · Action: Existing action');
});
it('keeps unknown codes and skips absent fields', async () => {
  expect(await formatTimelineText({ code: 'unknown' }, [{ field: 'code' }, { field: 'absent' }], key => key)).toBe('unknown');
});
it('preserves literal operator notes and suppresses unchanged before/after fields', async () => {
  const note = 't:ticket.action.ASSIGN ${actor}\nOriginal operator note';
  expect(
    await formatTimelineText(
      { note, actor: 'Alice', before_status: 'NEW', after_status: 'NEW' },
      [
        { field: 'actor', literal: true, label: 't:changedBy' },
        { field: 'after_status', previousField: 'before_status', mappingListId: '17' },
        { field: 'note', literal: true }
      ],
      key => 'translated:' + key
    )
  ).toBe('translated:changedBy: Alice · ' + note);
});
