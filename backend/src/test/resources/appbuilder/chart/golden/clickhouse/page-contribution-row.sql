SELECT formatDateTime(toStartOfInterval(__src."order_ts", INTERVAL 1 DAY), '%Y-%m-%dT%H:%i:%S') AS "order_ts",
       __src."status" AS "status",
       COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END) AS "cancellations",
       COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END) / NULLIF(SUM(COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END)) OVER (PARTITION BY toStartOfInterval(__src."order_ts", INTERVAL 1 DAY)), 0) AS "cancellations__share"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= toDateTime64('2026-10-29 00:00:00.000', 3, 'UTC') AND __src."order_ts" < toDateTime64('2026-11-04 10:15:00.000', 3, 'UTC'))
GROUP BY toStartOfInterval(__src."order_ts", INTERVAL 1 DAY), __src."status"
ORDER BY "order_ts" ASC
LIMIT 10000
