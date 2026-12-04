SELECT __src."status" AS "status",
       __src."region" AS "region",
       SUM(__src."amount") AS "revenue",
       CAST(SUM(__src."amount") AS DOUBLE PRECISION) / NULLIF(SUM(SUM(__src."amount")) OVER (PARTITION BY __src."region"), 0) AS "revenue__share"
FROM demo.orders AS __src
GROUP BY __src."status", __src."region"
ORDER BY "revenue" DESC
LIMIT 10000
