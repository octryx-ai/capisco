SELECT date_format(date_trunc('day', "order_ts"), '%Y-%m-%dT%H:%i:%s') AS "__x",
       "status" AS "__g1",
       COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS "__m1",
       CAST(COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS DOUBLE) / NULLIF(SUM(COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END)) OVER (PARTITION BY date_trunc('day', "order_ts")), 0) AS "__m1_share"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMP '2026-10-29 00:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-11-04 10:15:00.000 UTC')
GROUP BY date_trunc('day', "order_ts"), "status"
ORDER BY "__x" ASC
LIMIT 10001
