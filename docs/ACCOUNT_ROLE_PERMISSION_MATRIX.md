# Account role permission matrix

Administrators include Admin and Super Admin. All protected operations require an active account. Permissions come from the current database role.

| Operation | Guest | Customer | Driver | Admin | Super Admin |
|---|---|---|---|---|---|
| Login with active account credentials | Yes | Yes | Yes | Yes | Yes |
| Logout current session | — | Yes | Yes | Yes | Yes |
| UC001 Customer registration | Self-registration | Uses public route | Uses public route | Uses public route | Uses public route |
| UC001 Create Driver | — | — | — | Yes | Yes |
| UC001 Create Admin | — | — | — | — | Yes |
| UC002 View self | — | Yes | Yes | Yes | Yes |
| UC002 View or list other accounts | — | — | — | Yes | Yes |
| UC003 Edit own profile | — | Yes | Yes | Yes | Yes |
| UC003 Edit another Customer or Driver profile | — | — | — | Yes | Yes |
| UC003 Edit another Admin profile | — | — | — | — | Yes |
| UC004 Verify pending Customer | — | — | — | Yes | Yes |

Super Admin provisioning is through the existing secure bootstrap. The brief names the actors without a field-level or target-level permission matrix. Phase 3 uses these least-privilege defaults and leaves role, lifecycle and credential changes outside profile editing. Verification status is independent of activity. The future Booking service must require a verified customer.
