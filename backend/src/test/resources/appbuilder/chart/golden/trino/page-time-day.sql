SELECT date_format(date_trunc('day', (__src."order_ts" AT TIME ZONE 'Europe/Paris')), '%Y-%m-%dT%H:%i:%s') AS "order_ts",
       __src."region" AS "region",
       COUNT(*) AS "n",
       SUM(__src."amount") AS "revenue"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= TIMESTAMP '2026-10-28 23:00:00.000 UTC' AND __src."order_ts" < TIMESTAMP '2026-11-04 10:15:00.000 UTC')
  AND (__src."status" IN ('cancelled', 'pending'))
  AND (__src."processing_ms" >= 600)
GROUP BY date_trunc('day', (__src."order_ts" AT TIME ZONE 'Europe/Paris')), __src."region"
ORDER BY "order_ts" ASC
LIMIT 10000
