SELECT formatDateTime(toStartOfInterval(__src."order_ts", INTERVAL 15 MINUTE), '%Y-%m-%dT%H:%i:%S') AS "order_ts",
       COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END) AS "cancellations"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= toDateTime64('2026-11-04 00:00:00.000', 3, 'UTC') AND __src."order_ts" < toDateTime64('2026-11-05 00:00:00.000', 3, 'UTC'))
GROUP BY toStartOfInterval(__src."order_ts", INTERVAL 15 MINUTE)
ORDER BY "order_ts" ASC
LIMIT 10000
