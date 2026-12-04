SELECT date_format(date_trunc('month', (__src."order_ts" AT TIME ZONE 'Europe/Paris')), '%Y-%m-%dT%H:%i:%s') AS "order_ts",
       AVG(__src."processing_ms") AS "avg_processing"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= TIMESTAMP '2026-08-31 22:00:00.000 UTC' AND __src."order_ts" < TIMESTAMP '2026-11-04 10:15:00.000 UTC')
GROUP BY date_trunc('month', (__src."order_ts" AT TIME ZONE 'Europe/Paris'))
ORDER BY "order_ts" ASC
LIMIT 10000
