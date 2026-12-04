SELECT to_char((date_trunc('hour', "order_ts") + FLOOR(EXTRACT(MINUTE FROM "order_ts") / 15) * INTERVAL '15 minutes'), 'YYYY-MM-DD"T"HH24:MI:SS') AS "__x",
       COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS "__m1"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMPTZ '2026-11-04 00:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-11-05 00:00:00.000+00')
GROUP BY (date_trunc('hour', "order_ts") + FLOOR(EXTRACT(MINUTE FROM "order_ts") / 15) * INTERVAL '15 minutes')
ORDER BY "__x" ASC
LIMIT 10001
