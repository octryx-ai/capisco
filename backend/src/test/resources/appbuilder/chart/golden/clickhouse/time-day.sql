SELECT formatDateTime(toStartOfInterval(toTimeZone("order_ts", 'Europe/Paris'), INTERVAL 1 DAY), '%Y-%m-%dT%H:%i:%S') AS "__x",
       "region" AS "__g1",
       COUNT(*) AS "__m1",
       SUM("amount") AS "__m2"
FROM demo.orders AS __src
WHERE ("order_ts" >= toDateTime64('2026-10-28 23:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-04 10:15:00.000', 3, 'UTC'))
  AND ("status" IN ('cancelled', 'pending'))
  AND ("processing_ms" >= 600)
GROUP BY toStartOfInterval(toTimeZone("order_ts", 'Europe/Paris'), INTERVAL 1 DAY), "region"
ORDER BY "__x" ASC
LIMIT 10001
