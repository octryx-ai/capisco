SELECT to_char(date_trunc('day', __src."order_ts"), 'YYYY-MM-DD"T"HH24:MI:SS') AS "order_ts",
       __src."status" AS "status",
       COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END) AS "cancellations",
       CAST(COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END) AS DOUBLE PRECISION) / NULLIF(SUM(COUNT(CASE WHEN __src."status" = 'cancelled' THEN 1 END)) OVER (PARTITION BY date_trunc('day', __src."order_ts")), 0) AS "cancellations__share"
FROM demo.orders AS __src
WHERE (__src."order_ts" >= TIMESTAMPTZ '2026-10-29 00:00:00.000+00' AND __src."order_ts" < TIMESTAMPTZ '2026-11-04 10:15:00.000+00')
GROUP BY date_trunc('day', __src."order_ts"), __src."status"
ORDER BY "order_ts" ASC
LIMIT 10000
