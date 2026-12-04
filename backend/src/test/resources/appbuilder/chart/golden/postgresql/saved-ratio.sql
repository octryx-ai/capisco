SELECT to_char(date_trunc('hour', ("order_ts" AT TIME ZONE 'Europe/Paris')), 'YYYY-MM-DD"T"HH24:MI:SS') AS "__x",
       (CAST(COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS DOUBLE PRECISION) / NULLIF(COUNT(*), 0)) AS "__m1",
       COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS "__m2"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMPTZ '2026-11-04 04:15:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-11-04 10:15:00.000+00')
  AND ("region" = 'Group')
GROUP BY date_trunc('hour', ("order_ts" AT TIME ZONE 'Europe/Paris'))
ORDER BY "__x" ASC
LIMIT 10001
