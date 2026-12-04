SELECT to_char(date_trunc('day', "order_ts"), 'YYYY-MM-DD"T"HH24:MI:SS') AS "__x",
       "status" AS "__g1",
       COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS "__m1",
       CAST(COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS DOUBLE PRECISION) / NULLIF(SUM(COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END)) OVER (PARTITION BY date_trunc('day', "order_ts")), 0) AS "__m1_share"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMPTZ '2026-10-29 00:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-11-04 10:15:00.000+00')
GROUP BY date_trunc('day', "order_ts"), "status"
ORDER BY "__x" ASC
LIMIT 10001
