SELECT __src."store" AS "store",
       percentile_cont(0.95) WITHIN GROUP (ORDER BY __src."amount") AS "p95",
       percentile_cont(0.5) WITHIN GROUP (ORDER BY __src."processing_ms") AS "med",
       COUNT(DISTINCT __src."customer_hash") AS "customers"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= TIMESTAMPTZ '2026-11-03 10:15:00.000+00' AND __src."order_ts" < TIMESTAMPTZ '2026-11-04 10:15:00.000+00')
GROUP BY __src."store"
ORDER BY "p95" DESC
LIMIT 100
