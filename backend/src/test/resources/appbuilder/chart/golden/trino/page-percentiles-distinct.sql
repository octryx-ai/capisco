SELECT __src."store" AS "store",
       approx_percentile(CAST(__src."amount" AS DOUBLE), 0.95) AS "p95",
       approx_percentile(CAST(__src."processing_ms" AS DOUBLE), 0.5) AS "med",
       COUNT(DISTINCT __src."customer_hash") AS "customers"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= TIMESTAMP '2026-11-03 10:15:00.000 UTC' AND __src."order_ts" < TIMESTAMP '2026-11-04 10:15:00.000 UTC')
GROUP BY __src."store"
ORDER BY "p95" DESC
LIMIT 100
