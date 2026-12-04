SELECT date_format(date_trunc('day', __src."order_ts"), '%Y-%m-%dT%H:%i:%s') AS "order_ts",
       __src."status" AS "status",
       COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END) AS "cancellations",
       CAST(COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END) AS DOUBLE) / NULLIF(SUM(COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END)) OVER (PARTITION BY date_trunc('day', __src."order_ts")), 0) AS "cancellations__share"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= TIMESTAMP '2026-10-29 00:00:00.000 UTC' AND __src."order_ts" < TIMESTAMP '2026-11-04 10:15:00.000 UTC')
GROUP BY date_trunc('day', __src."order_ts"), __src."status"
ORDER BY "order_ts" ASC
LIMIT 10000
