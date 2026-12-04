SELECT COUNT(CASE WHEN __k = 0 THEN 1 END) AS "__m1",
       COUNT(CASE WHEN __k = 1 THEN 1 END) AS "__m1_s1",
       COUNT(CASE WHEN __k = 2 THEN 1 END) AS "__m1_s2",
       COUNT(DISTINCT CASE WHEN __k = 0 THEN "customer_hash" END) AS "__m2",
       COUNT(DISTINCT CASE WHEN __k = 1 THEN "customer_hash" END) AS "__m2_s1",
       COUNT(DISTINCT CASE WHEN __k = 2 THEN "customer_hash" END) AS "__m2_s2"
FROM demo.orders AS __src
ARRAY JOIN [0, 1, 2] AS __k
WHERE ("order_ts" >= toDateTime64('2026-11-02 23:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-03 23:00:00.000', 3, 'UTC')
    OR "order_ts" >= toDateTime64('2026-11-01 23:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-02 23:00:00.000', 3, 'UTC')
    OR "order_ts" >= toDateTime64('2025-11-02 23:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2025-11-03 23:00:00.000', 3, 'UTC'))
  AND (__k = 0 AND "order_ts" >= toDateTime64('2026-11-02 23:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-03 23:00:00.000', 3, 'UTC')
    OR __k = 1 AND "order_ts" >= toDateTime64('2026-11-01 23:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2026-11-02 23:00:00.000', 3, 'UTC')
    OR __k = 2 AND "order_ts" >= toDateTime64('2025-11-02 23:00:00.000', 3, 'UTC') AND "order_ts" < toDateTime64('2025-11-03 23:00:00.000', 3, 'UTC'))
ORDER BY "__m1" DESC
LIMIT 10001
