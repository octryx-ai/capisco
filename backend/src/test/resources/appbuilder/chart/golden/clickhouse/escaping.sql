-- series
SELECT "store" AS "__g1",
       COUNT(*) AS "__rank"
FROM demo.orders AS __src
WHERE ("store" LIKE unhex('2553686F7027204F5220313D31202D2D5C'))
  AND ("email" IS NOT NULL)
GROUP BY "store"
ORDER BY "__rank" DESC NULLS LAST, "store" ASC
LIMIT 2

-- chart
SELECT CASE WHEN ("store" = unhex('4127425C43')) THEN toString("store") ELSE unhex('4F27427269656E205C20436F') END AS "__g1",
       COUNT(*) AS "__m1"
FROM demo.orders AS __src
WHERE ("store" LIKE unhex('2553686F7027204F5220313D31202D2D5C'))
  AND ("email" IS NOT NULL)
GROUP BY CASE WHEN ("store" = unhex('4127425C43')) THEN toString("store") ELSE unhex('4F27427269656E205C20436F') END
ORDER BY "__m1" DESC
LIMIT 10001
