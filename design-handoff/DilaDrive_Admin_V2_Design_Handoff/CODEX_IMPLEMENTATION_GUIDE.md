# DilaDrive V2 implementation guide

Design review only. Start production implementation after explicit approval.

## Review and rebuild

Open `prototype/DilaDrive-Design-Hub.html` in a desktop browser. The Design Board opens interactive Admin, Customer and Driver screens with shared synthetic records. The Admin role selector switches between Admin and Super Admin. Reset data restores the baseline fixtures.

Run `npm ci` from `source/web-admin`. Run `npm run build` there for the standalone Admin prototype and run `node build.mjs` from `source/mobile` for the standalone Mobile prototype. Run `node source/hub/build.mjs` from the package root to rebuild the combined Hub.

## Integration after approval

- Reuse the existing tokens and two-column Admin forms. Put fixed headers and footers around the modal body. Keep Driver creation separate from optional Vehicle registration and linking.
- Use `PATCH /api/accounts/{id}` for managed updates and `PATCH /api/accounts/me` for self-service. Send `fullName` and `phone`. Corporate updates can include a full nested `customer` object with `companyName`, `companyAddress`, `contactPerson` and optional `companyRegNo`. Display email, role, customer type and verification as read-only.
- Map search and filters to the corresponding paginated API contracts for Accounts, Vehicles and Bookings. Verify pagination support for other resources.
- Use `GET /api/vehicle-categories` and `PUT /api/vehicle-categories/{id}/pricing` with `ratePerKm`. Display missing rates as Unconfigured. Validate a minimum of RM 0.01, at most two fractional digits and ten integer digits. Confirm the submitted rate. Use returned prices and preserve stored fares.
- Use `/api/business-documents` and protected type/ID and PDF paths. PO detail and preview require an applicable owned Corporate booking. Admin records externally issued POs.
- Preserve five booking steps and five Customer navigation destinations. Route the bell and Notifications tab to one inbox. Display held pair identity only after confirmation. Preserve the original booking when an edit fails. Bookings with existing documents can require a separate revision workflow.
- Show the Driver the next valid milestone only. Require image proof before completion and retain the selected image for retry. Customer and Admin trip progress is read-only.
- Confirm linked vehicle authorization, Customer activation and reconsideration, staff status actions, Driver/Vehicle association sequencing, and any quotation revision path before wiring these features.

All prototype rates, persons, files, routes and actions are demonstrations.
