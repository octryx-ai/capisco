SELECT to_char(date_trunc('month', (__src."order_ts" AT TIME ZONE 'Europe/Paris')), 'YYYY-MM-DD"T"HH24:MI:SS') AS "order_ts",
       AVG(__src."processing_ms") AS "avg_processing"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= TIMESTAMPTZ '2026-08-31 22:00:00.000+00' AND __src."order_ts" < TIMESTAMPTZ '2026-11-04 10:15:00.000+00')
GROUP BY date_trunc('month', (__src."order_ts" AT TIME ZONE 'Europe/Paris'))
ORDER BY "order_ts" ASC
LIMIT 10000
