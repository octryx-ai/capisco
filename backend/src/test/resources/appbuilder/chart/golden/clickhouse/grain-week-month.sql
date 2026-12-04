SELECT formatDateTime(toStartOfInterval(toTimeZone("order_ts", 'Europe/Paris'), INTERVAL 1 MONTH), '%Y-%m-%dT%H:%i:%S') AS "__x",
       AVG("processing_ms") AS "__m1"
FROM demo.orders AS __src
WHERE ("order_ts" >= toDateTime64('2026-08-31 22:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-04 10:15:00.000', 3, 'UTC'))
GROUP BY toStartOfInterval(toTimeZone("order_ts", 'Europe/Paris'), INTERVAL 1 MONTH)
ORDER BY "__x" ASC
LIMIT 10001
