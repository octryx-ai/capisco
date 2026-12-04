SELECT to_char(date_trunc('day', ("order_ts" AT TIME ZONE 'Europe/Paris')), 'YYYY-MM-DD"T"HH24:MI:SS') AS "__x",
       "region" AS "__g1",
       COUNT(*) AS "__m1",
       SUM("amount") AS "__m2"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMPTZ '2026-10-28 23:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-11-04 10:15:00.000+00')
  AND ("status" IN ('cancelled', 'pending'))
  AND ("processing_ms" >= 600)
GROUP BY date_trunc('day', ("order_ts" AT TIME ZONE 'Europe/Paris')), "region"
ORDER BY "__x" ASC
LIMIT 10001
