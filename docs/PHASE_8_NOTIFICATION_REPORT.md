# Phase 8 UC024 View Notification

The inbox uses the existing `notification` table and transactional event writers. The package-by-layer implementation adds `NotificationController`, `NotificationService`, `NotificationView` and `NotificationMapper`. It extends the existing `Notification` model and `NotificationRepository` and reuses the PostgreSQL fixtures in `Phase5IntegrationTest`. The schema, Flyway migrations and UC025 pricing implementation remain unchanged.

## API contracts

All routes require a valid bearer token for an active Admin, Super Admin, Driver or Customer. The authenticated account supplies the recipient for every operation.

| Method and route | Result |
|---|---|
| `GET /api/notifications?page=0&size=20` | **200** with `items`, `page`, `size` and `total`. Pages are zero-based. The default size is 20 and the permitted range is 1–100. Results sort by `createdAt` descending and then by notification ID descending. An empty inbox returns `items: []` and `total: 0`. |
| `GET /api/notifications/unread-count` | **200** with `{"unreadCount":0}` for an inbox with no unread notifications. The count covers the entire inbox. |
| `PUT /api/notifications/{id}/read` | **204** with an empty body, including on repeats. No request body is required. The first successful request records the server timestamp. **404** covers both a missing notification and one addressed to another account. |

Invalid pagination or IDs return **400**. Missing JWTs and JWTs for inactive accounts return **401**. Inbox items carry `id`, `type`, `title`, `message`, `createdAt`, `read`, `readAt` and `targetRoute`. Timestamps use ISO 8601. `readAt` is null until read, and `targetRoute` can be null. The route is an application destination. The destination API checks the caller independently, including when a former driver's inbox retains an older assignment notification.

The service marks only an unread row matching both recipient and notification ID. The conditional update preserves the original read timestamp when requests repeat or overlap.

## Executed verification

`mvn -f backend/pom.xml clean package` succeeded with `DILADRIVE_RUN_DB_TESTS=true` against an isolated PostgreSQL 18.6 database. **82 tests passed with zero failures, errors or skips.** This includes the existing UC025 pricing validation and integration tests and six new UC024 cases.

- Four role cases verified empty inboxes, recipient isolation, stable pagination across equal timestamps, unread counts, persisted read state, repeat requests preserving the first timestamp, and 404 responses for foreign and missing IDs.
- The authentication case verified HTTP 401 for inactive and unauthenticated callers, unchanged read state after denied requests, and HTTP 400 for an oversized page request.
- The reassignment case followed an actual assignment notification to its Trip API. The former driver received 200 before reassignment and 404 afterward. The replacement driver received 200.
- Flyway applied both existing migrations. `database/verify_schema.ps1` confirmed 14 domain tables, 155 columns, 26 direct foreign keys and two composite foreign keys.

## Open items

Device registration and Firebase Cloud Messaging delivery await scope approval. The existing logout token revocation path remains available.
