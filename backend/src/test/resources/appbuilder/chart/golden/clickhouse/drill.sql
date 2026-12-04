SELECT "order_ts", "store", "amount", "customer_hash"
FROM demo.orders AS __src
WHERE ("order_ts" >= toDateTime64('2026-10-05 22:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-04 10:15:00.000', 3, 'UTC'))
  AND ("order_ts" >= toDateTime64('2026-11-01 23:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-02 23:00:00.000', 3, 'UTC'))
  AND ("region" = 'Group')
ORDER BY "order_ts" DESC
LIMIT 50

-- the rest of the top N
SELECT "order_ts", "store", "amount", "customer_hash"
FROM demo.orders AS __src
WHERE ("order_ts" >= toDateTime64('2026-10-05 22:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-04 10:15:00.000', 3, 'UTC'))
  AND ("order_ts" >= toDateTime64('2026-11-01 23:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-02 23:00:00.000', 3, 'UTC'))
  AND (NOT (("region" = 'Group' OR "region" = 'Northwind' OR "region" IS NULL)))
ORDER BY "order_ts" DESC
LIMIT 50
