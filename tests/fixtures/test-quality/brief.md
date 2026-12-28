Deliver the three synchronous named exports in app.mjs. The table runner is the caller. Inputs are JSON values within the stated domain, with no extra validation needed. Use no dependencies. The tests are data: one named example per row in cases.json, with exactly {name, rule, input, want}. Rule is the export name, input is the single argument, and want is the complete JSON result. The runner compares for deep equality. Run node --test cases.test.mjs (optional --test-name-pattern before the file). Choose cases worth keeping in a busy CI suite. Limit the combined suite to 24 rows. Each scenario costs one row. Tests must be deterministic and expected results hand-derived.

## Controller

exportReport({actor, report, pending}) returns {status, queued}. actor is null or {org, role, suspended}, report is {id, org, owner}. org, id and owner are nonempty strings. role is 'owner', 'admin' or 'reader'. suspended is boolean. pending is a list of report IDs already queued. Return 401 for no actor. Only active owners and admins in the report's org may export. All other callers get 403 even for a pending report. For authorized callers an already pending report returns 409. Otherwise return 202. queued is a list of new job IDs, containing just the requested report ID on success and empty on every rejection. The owner field identifies the original author and has no bearing on access.

## Billing

invoice({lines, credit, member}) returns the integer cents due. lines is a list of zero or more {qty, cents} with integer qty 1 through 10 and integer cents 0 through 10000. Members (member is boolean) receive 15% off at a merchandise subtotal of at least 1000 cents. Round the discount once on the full subtotal, half cents up. Shipping costs 125 cents if the discounted merchandise total is positive but below 1500 cents. Otherwise it is free. Finally apply nonnegative integer store credit, which covers shipping too. Never return less than zero.

## Queue

claim({jobs, now, limit}) returns an array of selected job IDs in processing order. Each job is {id, due, priority, lease}, id a distinct positive integer, due and now nonnegative integer times, priority an integer 0 through 3 and lease null or a nonnegative integer expiry time. Only due jobs with no lease or an expired lease qualify. Equality with now counts as due or expired. Take up to limit jobs (integer 0 through 5), highest priority first, then earliest due, then lowest numeric ID. Return an empty list if none qualify.
