SELECT formatDateTime(toStartOfInterval(toTimeZone(__src."order_ts", 'Europe/Paris'), INTERVAL 1 MONTH), '%Y-%m-%dT%H:%i:%S') AS "order_ts",
       AVG(__src."processing_ms") AS "avg_processing"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= toDateTime64('2026-08-31 22:00:00.000', 3, 'UTC') AND __src."order_ts" < toDateTime64('2026-11-04 10:15:00.000', 3, 'UTC'))
GROUP BY toStartOfInterval(toTimeZone(__src."order_ts", 'Europe/Paris'), INTERVAL 1 MONTH)
ORDER BY "order_ts" ASC
LIMIT 10000
