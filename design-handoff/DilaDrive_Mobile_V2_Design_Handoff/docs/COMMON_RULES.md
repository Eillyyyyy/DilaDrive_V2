## Rules that apply to both packages

- Design phase only. Do not start implementation until the owner explicitly approves the complete design.
- Do not change the Spring Boot backend, PostgreSQL schema, Flyway migrations, MVC architecture, API contracts or finalized business rules.
- Do not invent endpoints, API keys or secrets. Review the backend checks and open contracts in the traceability matrix.md). Confirm each against the real backend before wiring.
- Mock data is synthetic and must never be treated as production data. Do not fabricate successful API responses.
- Backend is authoritative. Prototype rules (fare, availability, 120-minute reassignment, quotation/PO readiness) are UI previews. Where the backend disagrees, the backend wins and the conflict is reported.
- No real payments, no Firebase push claims, no direct Flutter-to-PostgreSQL.
- Business rules shown in the prototype: 5 categories (Sedan 4, MPV 5, 10-Seater 8, 14-Seater 11, 18-Seater 15); smallest suitable available vehicle recommended; fare = road distance x category rate, no minimum fare; toll and parking actual; extra service RM60/hour prorated by minute (RM1/min); Admin confirms final charges; luggage small 1 / medium 2 / large 3 units, not shown to customers; quotation optional for both customer types, PO optional and Corporate only, Admin records an external PO; verify and assign are one atomic step reusing the held pair; update/cancel only while Pending; reassignment needs 120 minutes or an emergency reason and is blocked at or after pickup; one mandatory proof image after Arrived at Destination; receipt only after payment confirmed outside the system.
- Sample fares and rates are illustrative mock data.
