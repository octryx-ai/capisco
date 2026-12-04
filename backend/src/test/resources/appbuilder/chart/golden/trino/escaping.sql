-- series
SELECT "store" AS "__g1",
       COUNT(*) AS "__rank"
FROM demo.orders AS __src
WHERE ("store" LIKE '%Shop'' OR 1=1 --\')
  AND ("email" IS NOT NULL)
GROUP BY "store"
ORDER BY "__rank" DESC NULLS LAST, "store" ASC
LIMIT 2

-- chart
SELECT CASE WHEN ("store" = 'A''B\C') THEN CAST("store" AS VARCHAR) ELSE 'O''Brien \ Co' END AS "__g1",
       COUNT(*) AS "__m1"
FROM demo.orders AS __src
WHERE ("store" LIKE '%Shop'' OR 1=1 --\')
  AND ("email" IS NOT NULL)
GROUP BY CASE WHEN ("store" = 'A''B\C') THEN CAST("store" AS VARCHAR) ELSE 'O''Brien \ Co' END
ORDER BY "__m1" DESC
LIMIT 10001
