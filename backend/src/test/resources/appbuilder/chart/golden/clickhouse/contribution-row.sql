SELECT formatDateTime(toStartOfInterval("order_ts", INTERVAL 1 DAY), '%Y-%m-%dT%H:%i:%S') AS "__x",
       "status" AS "__g1",
       COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS "__m1",
       COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) / NULLIF(SUM(COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END)) OVER (PARTITION BY toStartOfInterval("order_ts", INTERVAL 1 DAY)), 0) AS "__m1_share"
FROM demo.orders AS __src
WHERE ("order_ts" >= toDateTime64('2026-10-29 00:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-04 10:15:00.000', 3, 'UTC'))
GROUP BY toStartOfInterval("order_ts", INTERVAL 1 DAY), "status"
ORDER BY "__x" ASC
LIMIT 10001
