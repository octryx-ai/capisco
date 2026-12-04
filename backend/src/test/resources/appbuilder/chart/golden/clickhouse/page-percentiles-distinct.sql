SELECT __src."store" AS "store",
       quantile(0.95)(__src."amount") AS "p95",
       quantile(0.5)(__src."processing_ms") AS "med",
       COUNT(DISTINCT __src."customer_hash") AS "customers"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= toDateTime64('2026-11-03 10:15:00.000', 3, 'UTC') AND __src."order_ts" < toDateTime64('2026-11-04 10:15:00.000', 3, 'UTC'))
GROUP BY __src."store"
ORDER BY "p95" DESC
LIMIT 100
