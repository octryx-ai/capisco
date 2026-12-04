SELECT formatDateTime(toStartOfInterval(toTimeZone(__src."order_ts", 'Europe/Paris'), INTERVAL 1 HOUR), '%Y-%m-%dT%H:%i:%S') AS "order_ts",
       (COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END) / NULLIF(COUNT(*), 0)) AS "cancel_rate",
       COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END) AS "cancellations"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= toDateTime64('2026-11-04 04:15:00.000', 3, 'UTC') AND __src."order_ts" < toDateTime64('2026-11-04 10:15:00.000', 3, 'UTC'))
  AND (__src."region" = 'Group')
GROUP BY toStartOfInterval(toTimeZone(__src."order_ts", 'Europe/Paris'), INTERVAL 1 HOUR)
ORDER BY "order_ts" ASC
LIMIT 10000
