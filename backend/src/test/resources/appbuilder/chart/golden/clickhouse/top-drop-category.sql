-- series
SELECT "store" AS "__g1",
       SUM("amount") AS "__rank"
FROM demo.orders AS __src
WHERE ("order_ts" >= toDateTime64('2026-11-01 00:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-12-01 00:00:00.000', 3, 'UTC'))
GROUP BY "store"
ORDER BY "__rank" DESC NULLS LAST, "store" ASC
LIMIT 3

-- chart
SELECT "store" AS "__x",
       SUM("amount") AS "__m1"
FROM demo.orders AS __src
WHERE ("order_ts" >= toDateTime64('2026-11-01 00:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-12-01 00:00:00.000', 3, 'UTC'))
  AND (("store" = 'Group' OR "store" = 'Northwind' OR "store" IS NULL))
GROUP BY "store"
ORDER BY "__m1" DESC
LIMIT 10001
