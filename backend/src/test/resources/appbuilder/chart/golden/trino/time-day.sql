SELECT date_format(date_trunc('day', ("order_ts" AT TIME ZONE 'Europe/Paris')), '%Y-%m-%dT%H:%i:%s') AS "__x",
       "region" AS "__g1",
       COUNT(*) AS "__m1",
       SUM("amount") AS "__m2"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMP '2026-10-28 23:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-11-04 10:15:00.000 UTC')
  AND ("status" IN ('cancelled', 'pending'))
  AND ("processing_ms" >= 600)
GROUP BY date_trunc('day', ("order_ts" AT TIME ZONE 'Europe/Paris')), "region"
ORDER BY "__x" ASC
LIMIT 10001
