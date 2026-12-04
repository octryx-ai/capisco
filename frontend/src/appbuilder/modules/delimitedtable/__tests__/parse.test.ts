import { parseDelimited } from '../parse';

const columns = [{ name: 'ShopName' }, { name: 'Country' }, { name: 'Year' }];

describe('parseDelimited', () => {
  it('splits rows and fields', () => {
    expect(parseDelimited('Shop A;DE;2024|Shop B;US;2023', '|', ';', columns)).toEqual([
      { ShopName: 'Shop A', Country: 'DE', Year: '2024' },
      { ShopName: 'Shop B', Country: 'US', Year: '2023' }
    ]);
  });

  it('fills missing fields with empty values', () => {
    expect(parseDelimited('Shop A;DE', '|', ';', columns)).toEqual([
      { ShopName: 'Shop A', Country: 'DE', Year: '' }
    ]);
  });

  it('discards surplus fields', () => {
    expect(parseDelimited('A;B;C;D;E', '|', ';', columns)).toEqual([
      { ShopName: 'A', Country: 'B', Year: 'C' }
    ]);
  });

  it('ignores empty rows', () => {
    expect(parseDelimited('A;B;C||D;E;F|', '|', ';', columns)).toHaveLength(2);
  });

  it('returns nothing without a value or without columns', () => {
    expect(parseDelimited('', '|', ';', columns)).toEqual([]);
    expect(parseDelimited('A;B;C', '|', ';', [])).toEqual([]);
  });
});
