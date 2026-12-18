# Supabase data operations

`service_areas` must contain only Andy-confirmed ZIP × service records. Do not put a customer, staff member's name, phone number, email, or other PII in `approved_by` or `notes`.

Intake retention period: **待确认 / TBC** (Kenny/legal must approve it before production use). Once a period is approved, an administrator can schedule a server-side purge such as the following, replacing `X` with the approved number of days:

```sql
-- delete from public.intake_requests
-- where created_at < now() - interval 'X days'; -- X: 待确认 / TBC
```

Before deleting, confirm legal-hold, export, and incident-handling requirements. The static site must use only the anon public key; never add a `service_role` key to a repository, config file, browser, or GitHub Pages.
