-- series
SELECT "region" AS "__g1",
       COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS "__rank"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMP '2026-10-06 00:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-11-04 10:15:00.000 UTC')
GROUP BY "region"
ORDER BY "__rank" DESC NULLS LAST, "region" ASC
LIMIT 3

-- chart
SELECT date_format(date_trunc('day', "order_ts"), '%Y-%m-%dT%H:%i:%s') AS "__x",
       CASE WHEN ("region" = 'Group' OR "region" = 'Northwind' OR "region" IS NULL) THEN CAST("region" AS VARCHAR) ELSE 'Other' END AS "__g1",
       COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS "__m1"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMP '2026-10-06 00:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-11-04 10:15:00.000 UTC')
GROUP BY date_trunc('day', "order_ts"), CASE WHEN ("region" = 'Group' OR "region" = 'Northwind' OR "region" IS NULL) THEN CAST("region" AS VARCHAR) ELSE 'Other' END
ORDER BY "__x" ASC
LIMIT 10001
