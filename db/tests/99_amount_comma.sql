select test.suite('99 an amount typed with a comma');
-- A phone that writes 12,50 has no point on its number keys: 12,50 was read as $1,250 (platform REQ-120).
select test.eq('typed amounts in cents', (select string_agg(coalesce(app.cents(x)::text, 'none'), ' ' order by n)
  from unnest(array['12,50', '12,5', '$12,50', ' 12.50 ', '1,250', '$1,250.00', '1,250,000', '$ 1,250', '0', '', 'ten', '-5', null, '1.250,00', '1250,50', '0,05', '1,250.00']) with ordinality t(x, n)),
  '1250 1250 1250 1250 125000 125000 none 125000 0 none none none none 125000 125050 5 125000');
