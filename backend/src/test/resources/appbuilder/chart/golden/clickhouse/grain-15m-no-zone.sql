SELECT formatDateTime(toStartOfInterval("order_ts", INTERVAL 15 MINUTE), '%Y-%m-%dT%H:%i:%S') AS "__x",
       COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS "__m1"
FROM demo.orders AS __src
WHERE ("order_ts" >= toDateTime64('2026-11-04 00:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-05 00:00:00.000', 3, 'UTC'))
GROUP BY toStartOfInterval("order_ts", INTERVAL 15 MINUTE)
ORDER BY "__x" ASC
LIMIT 10001
