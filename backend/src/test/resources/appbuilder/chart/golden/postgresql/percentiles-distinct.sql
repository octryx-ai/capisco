SELECT "store" AS "__g1",
       percentile_cont(0.95) WITHIN GROUP (ORDER BY "amount") AS "__m1",
       percentile_cont(0.5) WITHIN GROUP (ORDER BY "processing_ms") AS "__m2",
       COUNT(DISTINCT "customer_hash") AS "__m3"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMPTZ '2026-11-03 10:15:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-11-04 10:15:00.000+00')
GROUP BY "store"
ORDER BY "__m1" DESC
LIMIT 101
