SELECT "status" AS "__x",
       "region" AS "__g1",
       SUM("amount") AS "__m1",
       CAST(SUM("amount") AS DOUBLE PRECISION) / NULLIF(SUM(SUM("amount")) OVER (PARTITION BY "region"), 0) AS "__m1_share"
FROM demo.orders AS __src
GROUP BY "status", "region"
ORDER BY "__m1" DESC
LIMIT 10001
