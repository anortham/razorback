# Boundary checks

Apply the rows that match the change. During an audit, report evidence and missing facts. Design starts after acceptance.

| Check | Look for | Example |
|---|---|---|
| Ownership | Identify who owns each rule and state transition. Group code that changes for the same reason. | Billing owns refund eligibility. Keep receipt formatting separate even when both use the order. |
| Dependency direction | Trace imports and calls. Identify which layer may depend on the other. | The database adapter can use the order model. Keep database types out of pricing rules. |
| Failure | State the inputs, outputs, side effects and errors callers must handle. Check partial success and retries. | After a payment timeout, look up the original transaction before charging again. |
| Consistency | Name the writes that must succeed together. Test interruption between them. | Debit and credit both accounts in one transaction. For separate services, verify recovery after one side commits. |
| Compatibility | Check existing callers and stored records during upgrade and rollback. | Test old orders without the new field. Confirm older readers can still read new writes. |
| Operations | Identify how maintainers detect, diagnose and recover from failure. | Track the oldest queued job. Use a job ID to trace retries without logging customer data. |

## When to keep a boundary

- Keep a single storage adapter if it hides transaction and retry rules from several callers.
- Remove a wrapper that only renames a method when callers need no additional knowledge after deletion.
- Prefer a clear operation with explicit inputs and results over a single method with hidden mode flags.
- Test the order total through checkout. Keep focused rounding tests if totals hide which calculation failed.

## When to revisit a decision

An old record can still apply. A measured queue backlog above the accepted limit can justify reopening a capacity decision.
Show the old limit, the new measurement and the affected callers. Record the replacement only after acceptance.
