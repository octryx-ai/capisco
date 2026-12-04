SELECT to_char((date_trunc('hour', CASE __k WHEN 1 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '7 days') WHEN 2 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '14 days') WHEN 3 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '21 days') WHEN 4 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '28 days') ELSE ("order_ts" AT TIME ZONE 'Europe/Paris') END) + FLOOR(EXTRACT(MINUTE FROM CASE __k WHEN 1 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '7 days') WHEN 2 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '14 days') WHEN 3 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '21 days') WHEN 4 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '28 days') ELSE ("order_ts" AT TIME ZONE 'Europe/Paris') END) / 15) * INTERVAL '15 minutes'), 'YYYY-MM-DD"T"HH24:MI:SS') AS "__x",
       COUNT(CASE WHEN __k = 0 AND "status" = 'cancelled' THEN 1 END) AS "__m1",
       COUNT(CASE WHEN __k = 1 AND "status" = 'cancelled' THEN 1 END) AS "__m1_s1",
       COUNT(CASE WHEN __k = 2 AND "status" = 'cancelled' THEN 1 END) AS "__m1_s2",
       COUNT(CASE WHEN __k = 3 AND "status" = 'cancelled' THEN 1 END) AS "__m1_s3",
       COUNT(CASE WHEN __k = 4 AND "status" = 'cancelled' THEN 1 END) AS "__m1_s4"
FROM demo.orders AS __src
CROSS JOIN (VALUES (0), (1), (2), (3), (4)) AS __s(__k)
WHERE ("order_ts" >= TIMESTAMPTZ '2026-11-03 23:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-11-04 23:00:00.000+00'
    OR "order_ts" >= TIMESTAMPTZ '2026-10-27 23:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-10-28 23:00:00.000+00'
    OR "order_ts" >= TIMESTAMPTZ '2026-10-20 22:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-10-21 22:00:00.000+00'
    OR "order_ts" >= TIMESTAMPTZ '2026-10-13 22:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-10-14 22:00:00.000+00'
    OR "order_ts" >= TIMESTAMPTZ '2026-10-06 22:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-10-07 22:00:00.000+00')
  AND (__k = 0 AND "order_ts" >= TIMESTAMPTZ '2026-11-03 23:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-11-04 23:00:00.000+00'
    OR __k = 1 AND "order_ts" >= TIMESTAMPTZ '2026-10-27 23:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-10-28 23:00:00.000+00'
    OR __k = 2 AND "order_ts" >= TIMESTAMPTZ '2026-10-20 22:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-10-21 22:00:00.000+00'
    OR __k = 3 AND "order_ts" >= TIMESTAMPTZ '2026-10-13 22:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-10-14 22:00:00.000+00'
    OR __k = 4 AND "order_ts" >= TIMESTAMPTZ '2026-10-06 22:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-10-07 22:00:00.000+00')
GROUP BY (date_trunc('hour', CASE __k WHEN 1 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '7 days') WHEN 2 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '14 days') WHEN 3 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '21 days') WHEN 4 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '28 days') ELSE ("order_ts" AT TIME ZONE 'Europe/Paris') END) + FLOOR(EXTRACT(MINUTE FROM CASE __k WHEN 1 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '7 days') WHEN 2 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '14 days') WHEN 3 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '21 days') WHEN 4 THEN (("order_ts" AT TIME ZONE 'Europe/Paris') + INTERVAL '28 days') ELSE ("order_ts" AT TIME ZONE 'Europe/Paris') END) / 15) * INTERVAL '15 minutes')
ORDER BY "__x" ASC
LIMIT 10001
