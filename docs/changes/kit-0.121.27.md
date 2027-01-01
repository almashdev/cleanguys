# Change record: an amount field of the website takes a comma key (site and app kit 0.121.27, no migration)

- A phone set to a region that writes 12,50 has a comma and no point on its number keys. When a person leaves an amount field, or sends the form, 12,50 now shows as 12.50 and $1,250 as 1250 before the browser checks it (platform REQ-120). `<Amounts />` stands once in each root layout: our own site and a partner's site.
- The database already reads both ways of writing (0228).
- No amount on this site may be below zero, so no field needs a minus key: `app.cents` refuses one.
