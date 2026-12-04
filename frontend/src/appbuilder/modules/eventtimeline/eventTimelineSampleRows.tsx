import { HOUR } from './timeScale';

/** Editor preview: the shipments of one customer, with a group of parcels held at two hubs. */
const SAMPLE_ROWS = (() => {
  const base = Date.UTC(2026, 6, 27, 6, 0);
  const rows: any[] = [];
  const add = (hours: number, amount: number, status: string, site: string, country: string, channel: string) =>
    rows.push({ event_time: new Date(base + hours * HOUR).toISOString(), amount, currency: 'USD', status, site, country, channel });
  add(6.5, 29.96, 'Completed', 'hub-north', 'DE', 'location');
  add(9.2, 34.62, 'Completed', 'depot-west', 'DE', 'location');
  add(9.4, 105, 'Completed', 'depot-south', 'AT', 'location');
  add(30, 12.4, 'Pending', 'store-online', 'IE', 'computer');
  add(51.8, 66.1, 'Completed', 'store-online', 'DE', 'computer');
  add(78.4, 18.9, 'Completed', 'depot-west', 'DE', 'location');
  const held: Array<[number, number, string, string, string]> = [
    [105.5, 181.7, 'hub-port', 'NL', 'location'],
    [105.6, 98.73, 'hub-east', 'PL', 'location'],
    [105.75, 232.57, 'hub-port', 'NL', 'location'],
    [105.8, 299.6, 'hub-port', 'NL', 'location'],
    [105.95, 79.1, 'hub-east', 'PL', 'location'],
    [106.05, 133.27, 'hub-port', 'NL', 'location'],
    [106.1, 105.85, 'hub-east', 'PL', 'location'],
    [106.2, 412, 'hub-port', 'NL', 'location'],
    [106.35, 64.2, 'hub-east', 'PL', 'location']
  ];
  held.forEach(([h, amount, site, country, channel]) => add(h, amount, 'Blocked', site, country, channel));
  return rows;
})();

export { SAMPLE_ROWS };
