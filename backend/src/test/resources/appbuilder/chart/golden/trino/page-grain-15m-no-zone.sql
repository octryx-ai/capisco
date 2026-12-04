SELECT date_format(date_add('minute', -(minute(__src."order_ts") % 15), date_trunc('minute', __src."order_ts")), '%Y-%m-%dT%H:%i:%s') AS "order_ts",
       COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END) AS "cancellations"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= TIMESTAMP '2026-11-04 00:00:00.000 UTC' AND __src."order_ts" < TIMESTAMP '2026-11-05 00:00:00.000 UTC')
GROUP BY date_add('minute', -(minute(__src."order_ts") % 15), date_trunc('minute', __src."order_ts"))
ORDER BY "order_ts" ASC
LIMIT 10000
