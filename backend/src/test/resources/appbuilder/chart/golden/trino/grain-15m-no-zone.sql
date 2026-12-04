SELECT date_format(date_add('minute', -(minute("order_ts") % 15), date_trunc('minute', "order_ts")), '%Y-%m-%dT%H:%i:%s') AS "__x",
       COUNT(CASE WHEN "status" = 'cancelled' THEN 1 END) AS "__m1"
FROM demo.orders AS __src
WHERE ("order_ts" >= TIMESTAMP '2026-11-04 00:00:00.000 UTC' AND "order_ts" < TIMESTAMP '2026-11-05 00:00:00.000 UTC')
GROUP BY date_add('minute', -(minute("order_ts") % 15), date_trunc('minute', "order_ts"))
ORDER BY "__x" ASC
LIMIT 10001
