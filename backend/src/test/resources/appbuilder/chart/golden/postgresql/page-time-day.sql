SELECT to_char(date_trunc('day', (__src."order_ts" AT TIME ZONE 'Europe/Paris')), 'YYYY-MM-DD"T"HH24:MI:SS') AS "order_ts",
       __src."region" AS "region",
       COUNT(*) AS "n",
       SUM(__src."amount") AS "revenue"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= TIMESTAMPTZ '2026-10-28 23:00:00.000+00' AND __src."order_ts" < TIMESTAMPTZ '2026-11-04 10:15:00.000+00')
  AND (__src."status" IN ('cancelled', 'pending'))
  AND (__src."processing_ms" >= 600)
GROUP BY date_trunc('day', (__src."order_ts" AT TIME ZONE 'Europe/Paris')), __src."region"
ORDER BY "order_ts" ASC
LIMIT 10000
