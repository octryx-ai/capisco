SELECT date_format(date_trunc('month', ("order_ts" AT TIME ZONE 'Europe/Paris')), '%Y-%m-%dT%H:%i:%s') AS "__x",
       AVG("processing_ms") AS "__m1"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMP '2026-08-31 22:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-11-04 10:15:00.000 UTC')
GROUP BY date_trunc('month', ("order_ts" AT TIME ZONE 'Europe/Paris'))
ORDER BY "__x" ASC
LIMIT 10001
