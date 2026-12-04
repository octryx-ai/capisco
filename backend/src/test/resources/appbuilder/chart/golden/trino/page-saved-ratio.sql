SELECT date_format(date_trunc('hour', (__src."order_ts" AT TIME ZONE 'Europe/Paris')), '%Y-%m-%dT%H:%i:%s') AS "order_ts",
       (CAST(COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END) AS DOUBLE) / NULLIF(COUNT(*), 0)) AS "cancel_rate",
       COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END) AS "cancellations"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= TIMESTAMP '2026-11-04 04:15:00.000 UTC' AND __src."order_ts" < TIMESTAMP '2026-11-04 10:15:00.000 UTC')
  AND (__src."region" = 'Group')
GROUP BY date_trunc('hour', (__src."order_ts" AT TIME ZONE 'Europe/Paris'))
ORDER BY "order_ts" ASC
LIMIT 10000
