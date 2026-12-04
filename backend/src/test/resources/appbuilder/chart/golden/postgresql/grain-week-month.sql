SELECT to_char(date_trunc('month', ("order_ts" AT TIME ZONE 'Europe/Paris')), 'YYYY-MM-DD"T"HH24:MI:SS') AS "__x",
       AVG("processing_ms") AS "__m1"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMPTZ '2026-08-31 22:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-11-04 10:15:00.000+00')
GROUP BY date_trunc('month', ("order_ts" AT TIME ZONE 'Europe/Paris'))
ORDER BY "__x" ASC
LIMIT 10001
