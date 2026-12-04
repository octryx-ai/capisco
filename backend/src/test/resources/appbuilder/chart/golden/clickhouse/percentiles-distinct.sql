SELECT "store" AS "__g1",
       quantile(0.95)("amount") AS "__m1",
       quantile(0.5)("processing_ms") AS "__m2",
       COUNT(DISTINCT "customer_hash") AS "__m3"
FROM demo.orders AS __src
WHERE ("order_ts" >= toDateTime64('2026-11-03 10:15:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-04 10:15:00.000', 3, 'UTC'))
GROUP BY "store"
ORDER BY "__m1" DESC
LIMIT 101
