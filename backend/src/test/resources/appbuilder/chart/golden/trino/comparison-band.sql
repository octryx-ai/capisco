SELECT date_format(date_add('minute', -(minute(CASE __k WHEN 1 THEN date_add('day', 7, ("order_ts" AT TIME ZONE 'Europe/Paris')) WHEN 2 THEN date_add('day', 14, ("order_ts" AT TIME ZONE 'Europe/Paris')) WHEN 3 THEN date_add('day', 21, ("order_ts" AT TIME ZONE 'Europe/Paris')) WHEN 4 THEN date_add('day', 28, ("order_ts" AT TIME ZONE 'Europe/Paris')) ELSE ("order_ts" AT TIME ZONE 'Europe/Paris') END) % 15), date_trunc('minute', CASE __k WHEN 1 THEN date_add('day', 7, ("order_ts" AT TIME ZONE 'Europe/Paris')) WHEN 2 THEN date_add('day', 14, ("order_ts" AT TIME ZONE 'Europe/Paris')) WHEN 3 THEN date_add('day', 21, ("order_ts" AT TIME ZONE 'Europe/Paris')) WHEN 4 THEN date_add('day', 28, ("order_ts" AT TIME ZONE 'Europe/Paris')) ELSE ("order_ts" AT TIME ZONE 'Europe/Paris') END)), '%Y-%m-%dT%H:%i:%s') AS "__x",
       COUNT(CASE WHEN __k = 0 AND "status" = 'cancelled' THEN 1 END) AS "__m1",
       COUNT(CASE WHEN __k = 1 AND "status" = 'cancelled' THEN 1 END) AS "__m1_s1",
       COUNT(CASE WHEN __k = 2 AND "status" = 'cancelled' THEN 1 END) AS "__m1_s2",
       COUNT(CASE WHEN __k = 3 AND "status" = 'cancelled' THEN 1 END) AS "__m1_s3",
       COUNT(CASE WHEN __k = 4 AND "status" = 'cancelled' THEN 1 END) AS "__m1_s4"
FROM demo.orders AS __src
CROSS JOIN UNNEST(ARRAY[0, 1, 2, 3, 4]) AS __s(__k)
WHERE ("order_ts" >= TIMESTAMP '2026-11-03 23:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-11-04 23:00:00.000 UTC'
    OR "order_ts" >= TIMESTAMP '2026-10-27 23:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-10-28 23:00:00.000 UTC'
    OR "order_ts" >= TIMESTAMP '2026-10-20 22:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-10-21 22:00:00.000 UTC'
    OR "order_ts" >= TIMESTAMP '2026-10-13 22:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-10-14 22:00:00.000 UTC'
    OR "order_ts" >= TIMESTAMP '2026-10-06 22:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-10-07 22:00:00.000 UTC')
  AND (__k = 0 AND "order_ts" >= TIMESTAMP '2026-11-03 23:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-11-04 23:00:00.000 UTC'
    OR __k = 1 AND "order_ts" >= TIMESTAMP '2026-10-27 23:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-10-28 23:00:00.000 UTC'
    OR __k = 2 AND "order_ts" >= TIMESTAMP '2026-10-20 22:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-10-21 22:00:00.000 UTC'
    OR __k = 3 AND "order_ts" >= TIMESTAMP '2026-10-13 22:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-10-14 22:00:00.000 UTC'
    OR __k = 4 AND "order_ts" >= TIMESTAMP '2026-10-06 22:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-10-07 22:00:00.000 UTC')
GROUP BY date_add('minute', -(minute(CASE __k WHEN 1 THEN date_add('day', 7, ("order_ts" AT TIME ZONE 'Europe/Paris')) WHEN 2 THEN date_add('day', 14, ("order_ts" AT TIME ZONE 'Europe/Paris')) WHEN 3 THEN date_add('day', 21, ("order_ts" AT TIME ZONE 'Europe/Paris')) WHEN 4 THEN date_add('day', 28, ("order_ts" AT TIME ZONE 'Europe/Paris')) ELSE ("order_ts" AT TIME ZONE 'Europe/Paris') END) % 15), date_trunc('minute', CASE __k WHEN 1 THEN date_add('day', 7, ("order_ts" AT TIME ZONE 'Europe/Paris')) WHEN 2 THEN date_add('day', 14, ("order_ts" AT TIME ZONE 'Europe/Paris')) WHEN 3 THEN date_add('day', 21, ("order_ts" AT TIME ZONE 'Europe/Paris')) WHEN 4 THEN date_add('day', 28, ("order_ts" AT TIME ZONE 'Europe/Paris')) ELSE ("order_ts" AT TIME ZONE 'Europe/Paris') END))
ORDER BY "__x" ASC
LIMIT 10001
