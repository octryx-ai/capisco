SELECT "store" AS "__g1",
       approx_percentile(CAST("amount" AS DOUBLE), 0.95) AS "__m1",
       approx_percentile(CAST("processing_ms" AS DOUBLE), 0.5) AS "__m2",
       COUNT(DISTINCT "customer_hash") AS "__m3"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMP '2026-11-03 10:15:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-11-04 10:15:00.000 UTC')
GROUP BY "store"
ORDER BY "__m1" DESC
LIMIT 101
