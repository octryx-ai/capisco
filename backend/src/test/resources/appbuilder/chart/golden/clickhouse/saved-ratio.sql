SELECT formatDateTime(toStartOfInterval(toTimeZone("order_ts", 'Europe/Paris'), INTERVAL 1 HOUR), '%Y-%m-%dT%H:%i:%S') AS "__x",
       (COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) / NULLIF(COUNT(*), 0)) AS "__m1",
       COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS "__m2"
FROM demo.orders AS __src
WHERE ("order_ts" >= toDateTime64('2026-11-04 04:15:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-04 10:15:00.000', 3, 'UTC'))
  AND ("region" = 'Group')
GROUP BY toStartOfInterval(toTimeZone("order_ts", 'Europe/Paris'), INTERVAL 1 HOUR)
ORDER BY "__x" ASC
LIMIT 10001
