# Mobile API-to-screen mapping

| UI | Use cases | Existing backend |
|---|---|---|
| Shared login, restored session and sign-out | Supporting authentication | POST /api/auth/login, GET /api/accounts/me, POST /api/auth/logout |
| Individual and Corporate registration | UC001 | POST /api/accounts/register with identity and customer objects |
| Profile, verification and permitted edits | UC002, UC003 | GET and PATCH /api/accounts/me. Driver licence replacement uses multipart account and licenceImage. Private driver documents use GET /api/accounts/{id}/documents/{document}. |
| Route, schedule, availability and review | UC008 | POST /api/bookings/estimate and POST /api/bookings. The estimate supplies the eligible categories, server price and road distance. |
| Bookings and booking detail | UC009, UC015 | GET /api/bookings and /api/bookings/{id}, GET /api/trips, and GET /api/trips/{id}. Customer trip results can be filtered by booking reference and checked by booking ID. |
| Pending edit and cancellation | UC010, UC011 | POST /api/bookings/{id}/estimate, PUT /api/bookings/{id} with booking and optional fare/category acceptance, POST /api/bookings/{id}/cancel |
| Driver dashboard, trips and history | UC015 | GET /api/trips with TODAY, UPCOMING, ACTIVE and COMPLETED scopes, and GET /api/trips/{id} |
| Driver milestones and proof | UC016, UC017 | PATCH /api/trips/{id}/status with status, PUT /api/trips/{id}/proof with multipart image, GET /api/trips/{id}/proof |
| Customer quotation and decision | UC019 | GET /api/quotations?bookingId=…, GET /api/quotations/{id}, POST /api/quotations/{id}/response with APPROVE or REJECT and rejectionReason when rejecting |
| Customer documents | UC023 | GET /api/business-documents, GET /api/business-documents/{type}/{id}, GET /api/business-documents/{type}/{id}/pdf with optional download=true |
| Shared inbox and unread badge | UC024 | GET /api/notifications, GET /api/notifications/unread-count, PUT /api/notifications/{id}/read. Destination access is rechecked by its own API. |

The approved backend provides no device registration, push delivery, mark-all-read, place-search endpoint or demonstrably configured production routing provider. Vehicle pricing and vehicle management endpoints are administrative. Live booking availability must come from estimates. The archive design's incident, payment and unsupported navigation/actions are outside scope.
