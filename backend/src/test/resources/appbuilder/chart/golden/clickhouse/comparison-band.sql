SELECT formatDateTime(toStartOfInterval(CASE __k WHEN 1 THEN addDays(toTimeZone("order_ts", 'Europe/Paris'), 7) WHEN 2 THEN addDays(toTimeZone("order_ts", 'Europe/Paris'), 14) WHEN 3 THEN addDays(toTimeZone("order_ts", 'Europe/Paris'), 21) WHEN 4 THEN addDays(toTimeZone("order_ts", 'Europe/Paris'), 28) ELSE toTimeZone("order_ts", 'Europe/Paris') END, INTERVAL 15 MINUTE), '%Y-%m-%dT%H:%i:%S') AS "__x",
       COUNT(CASE WHEN __k = 0 AND "status" = 'cancelled' THEN 1 END) AS "__m1",
       COUNT(CASE WHEN __k = 1 AND "status" = 'cancelled' THEN 1 END) AS "__m1_s1",
       COUNT(CASE WHEN __k = 2 AND "status" = 'cancelled' THEN 1 END) AS "__m1_s2",
       COUNT(CASE WHEN __k = 3 AND "status" = 'cancelled' THEN 1 END) AS "__m1_s3",
       COUNT(CASE WHEN __k = 4 AND "status" = 'cancelled' THEN 1 END) AS "__m1_s4"
FROM demo.orders AS __src
ARRAY JOIN [0, 1, 2, 3, 4] AS __k
WHERE ("order_ts" >= toDateTime64('2026-11-03 23:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-04 23:00:00.000', 3, 'UTC')
    OR "order_ts" >= toDateTime64('2026-10-27 23:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-10-28 23:00:00.000', 3, 'UTC')
    OR "order_ts" >= toDateTime64('2026-10-20 22:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-10-21 22:00:00.000', 3, 'UTC')
    OR "order_ts" >= toDateTime64('2026-10-13 22:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-10-14 22:00:00.000', 3, 'UTC')
    OR "order_ts" >= toDateTime64('2026-10-06 22:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-10-07 22:00:00.000', 3, 'UTC'))
  AND (__k = 0 AND "order_ts" >= toDateTime64('2026-11-03 23:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-04 23:00:00.000', 3, 'UTC')
    OR __k = 1 AND "order_ts" >= toDateTime64('2026-10-27 23:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-10-28 23:00:00.000', 3, 'UTC')
    OR __k = 2 AND "order_ts" >= toDateTime64('2026-10-20 22:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-10-21 22:00:00.000', 3, 'UTC')
    OR __k = 3 AND "order_ts" >= toDateTime64('2026-10-13 22:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-10-14 22:00:00.000', 3, 'UTC')
    OR __k = 4 AND "order_ts" >= toDateTime64('2026-10-06 22:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-10-07 22:00:00.000', 3, 'UTC'))
GROUP BY toStartOfInterval(CASE __k WHEN 1 THEN addDays(toTimeZone("order_ts", 'Europe/Paris'), 7) WHEN 2 THEN addDays(toTimeZone("order_ts", 'Europe/Paris'), 14) WHEN 3 THEN addDays(toTimeZone("order_ts", 'Europe/Paris'), 21) WHEN 4 THEN addDays(toTimeZone("order_ts", 'Europe/Paris'), 28) ELSE toTimeZone("order_ts", 'Europe/Paris') END, INTERVAL 15 MINUTE)
ORDER BY "__x" ASC
LIMIT 10001
