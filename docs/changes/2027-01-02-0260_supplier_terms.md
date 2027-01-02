# 0260 What a crew company is paid: its own share or amount, steps and a commission (supplier program)

- An Admin sets the pay of a company on its page: the standard share, its own share of the price before tax, or a set amount for each job. Up to five steps pay more from a number of finished jobs on. Its fee on its own site can differ too.
- Every offer, payout, statement and fee counts with it. A job the company took before keeps the pay of that moment, and an amount Dispatch types on an offer comes first. A company without pay terms is paid as before.
- The person who brought the company can get a commission: a percent of what CleanGuys keeps on its jobs, until a day if one is set. It is recorded when a person approves the payout, taken back when that payout is cancelled, and goes to the ledger. Finance pay it with pay and mark it on Tips. No money moves by itself.
- By hand: $1,000.00 before tax at 72.5 percent pays $725.00 and keeps $275.00; 10 percent of that is a commission of $27.50.
- Also fixed: finishing a very large job from a company's own site no longer fails on a number that is too big.

Settings: count jobs over 90 days (`sub_tier_days`), commission off (`sub_commission_on`).
Email: `subcontractor_pay_terms`, only when an Admin ticks it.
Migration: 0260_supplier_terms
Guide: admin, What a crew company is paid; staff, Subcontractor companies, Offers and Tips
Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_supplier_terms.sql
