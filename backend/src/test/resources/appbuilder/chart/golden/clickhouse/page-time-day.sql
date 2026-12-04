SELECT formatDateTime(toStartOfInterval(toTimeZone(__src."order_ts", 'Europe/Paris'), INTERVAL 1 DAY), '%Y-%m-%dT%H:%i:%S') AS "order_ts",
       __src."region" AS "region",
       COUNT(*) AS "n",
       SUM(__src."amount") AS "revenue"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= toDateTime64('2026-10-28 23:00:00.000', 3, 'UTC') AND __src."order_ts" < toDateTime64('2026-11-04 10:15:00.000', 3, 'UTC'))
  AND (__src."status" IN ('cancelled', 'pending'))
  AND (__src."processing_ms" >= 600)
GROUP BY toStartOfInterval(toTimeZone(__src."order_ts", 'Europe/Paris'), INTERVAL 1 DAY), __src."region"
ORDER BY "order_ts" ASC
LIMIT 10000
