-- series
SELECT "region" AS "__g1",
       COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS "__rank"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMPTZ '2026-10-06 00:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-11-04 10:15:00.000+00')
GROUP BY "region"
ORDER BY "__rank" DESC NULLS LAST, "region" ASC
LIMIT 3

-- chart
SELECT to_char(date_trunc('day', "order_ts"), 'YYYY-MM-DD"T"HH24:MI:SS') AS "__x",
       CASE WHEN ("region" = 'Group' OR "region" = 'Northwind' OR "region" IS NULL) THEN CAST("region" AS TEXT) ELSE 'Other' END AS "__g1",
       COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS "__m1"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMPTZ '2026-10-06 00:00:00.000+00' AND "order_ts" < TIMESTAMPTZ '2026-11-04 10:15:00.000+00')
GROUP BY date_trunc('day', "order_ts"), CASE WHEN ("region" = 'Group' OR "region" = 'Northwind' OR "region" IS NULL) THEN CAST("region" AS TEXT) ELSE 'Other' END
ORDER BY "__x" ASC
LIMIT 10001
