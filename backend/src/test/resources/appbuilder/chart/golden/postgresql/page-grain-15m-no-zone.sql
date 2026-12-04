SELECT to_char((date_trunc('hour', __src."order_ts") + FLOOR(EXTRACT(MINUTE FROM __src."order_ts") / 15) * INTERVAL '15 minutes'), 'YYYY-MM-DD"T"HH24:MI:SS') AS "order_ts",
       COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END) AS "cancellations"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= TIMESTAMPTZ '2026-11-04 00:00:00.000+00' AND __src."order_ts" < TIMESTAMPTZ '2026-11-05 00:00:00.000+00')
GROUP BY (date_trunc('hour', __src."order_ts") + FLOOR(EXTRACT(MINUTE FROM __src."order_ts") / 15) * INTERVAL '15 minutes')
ORDER BY "order_ts" ASC
LIMIT 10000
