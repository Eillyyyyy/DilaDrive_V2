const sections = [["A", "Admin Web"], ["B", "Shared Mobile Authentication"], ["C", "Customer Mobile"], ["D", "Driver Mobile"], ["E", "Shared Components and Dialogs"], ["F", "End-to-End Workflow Demonstrations"]];
const adminScreen = (t, a, e, r, i, o, n, l) => ({ id: "A-" + t, sec: "A", name: a, actor: "Admin", uc: e, entry: r, actions: i, next: o, rules: n, kind: "admin", mk: l });
const mobileScreen = (t, a, e, r, i, o, n, l, d, c) => ({ id: `${t}-${a}`, sec: t, name: e, actor: r, uc: i, entry: o, actions: n, next: l, rules: d, kind: "mobile", mk: c });
const customerScreen = (...t) => mobileScreen("C", ...t.slice(0, 1), t[1], "Customer", ...t.slice(2));
const driverScreen = (...t) => mobileScreen("D", ...t.slice(0, 1), t[1], "Driver", ...t.slice(2));
const guestScreen = (...t) => mobileScreen("B", ...t.slice(0, 1), t[1], "Guest", ...t.slice(2));
const individualSession = (t) => ({ role: "CUSTOMER", id: t.c.aisyah });
const corporateSession = (t) => ({ role: "CUSTOMER", id: t.c.nusantara });
const driverSession = (t) => ({ role: "DRIVER", id: t });
const mobileTarget = (t, a, e, r) => ({ session: t, start: { name: a, props: e }, state: r });
const bookingPreset = { pickupId: "klsentral", dropoffId: "klia1", dayOffset: 3, minutes: 600, pax: 2, category: "SEDAN", luggage: { small: 0, medium: 1, large: 0 } };
const screens = [
  adminScreen("01", "Sign In", [], "Open the web portal", "Sign in, validation", "Dashboard", "Admin accounts only; inactive accounts cannot sign in", () => ({ route: "dashboard", login: true })),
  adminScreen("02", "Dashboard", [], "After sign in; sidebar", "Open attention items, jump to bookings", "Bookings, Verify Booking", "Counts come from persisted records", () => ({ route: "dashboard" })),
  adminScreen("03", "Booking Calendar", ["UC009"], "Sidebar, Booking Calendar", "Browse days, open a booking", "Booking detail", "Status colours match badges", () => ({ route: "calendar" })),
  adminScreen("04", "Bookings list", ["UC009"], "Sidebar, Bookings", "Search, filter by status, open", "Booking detail", "Pending needs verification first", () => ({ route: "bookings" })),
  adminScreen("05", "Booking detail, Pending", ["UC009", "UC012"], "Bookings list", "Verify and assign, reject, record PO, prepare quotation", "Verify Booking", "Held driver is hidden from the customer; verify and assign are one atomic step", (t) => ({ route: "booking-" + t.b.pending })),
  adminScreen("06", "Booking detail, Assigned", ["UC009", "UC014"], "Bookings list", "Reassign, view trip, view history", "Assignment detail", "Reassignment blocked at or after pickup", (t) => ({ route: "booking-" + t.b.assigned })),
  adminScreen("07", "Verify Booking", ["UC012", "UC013"], "Booking detail", "Choose pair, confirm, reject with reason", "Assignments", "Reuses the held pair; requested quotation and PO must be ready", (t) => ({ route: "verify-" + t.b.pending })),
  adminScreen("08", "Assignments", ["UC013", "UC014"], "Sidebar, Assignments", "Filter by status, open", "Assignment detail", "Statuses: Held, Confirmed, Released, Reassigned, Completed", () => ({ route: "assignments" })),
  adminScreen("09", "Assignment detail and Reassign", ["UC014"], "Assignments, Booking detail", "Reassign with reason", "Booking detail", "120-minute rule, emergency reason, notify customer, old and new driver", (t) => ({ route: "assignment-" + t.b.assigned })),
  adminScreen("10", "Trips", ["UC015"], "Sidebar, Trips", "Filter, open", "Trip detail", "Read only for Admin", () => ({ route: "trips" })),
  adminScreen("11", "Trip detail", ["UC015", "UC016", "UC017"], "Trips", "View milestones and proof, confirm final charges", "Invoice", "Proof only after Arrived at Destination", (t) => ({ route: "trip-" + t.b.completed })),
  adminScreen("12", "Customers", ["UC002", "UC004"], "Sidebar, Customers", "Search, filter verification", "Customer detail", "Pending accounts are highlighted", () => ({ route: "customers" })),
  adminScreen("13", "Customer detail, Pending", ["UC002", "UC004"], "Customers", "Approve, reject with reason, activate or deactivate", "Customers", "Reason required to reject", (t) => ({ route: "customer-" + t.c.priya })),
  adminScreen("14", "Drivers", ["UC002"], "Sidebar, Drivers", "Search, open, Create Driver", "Driver detail, Driver form", "Licence expiry flagged", () => ({ route: "drivers" })),
  adminScreen("15", "Driver detail", ["UC002", "UC003"], "Drivers", "Edit, activate or deactivate, view vehicle", "Driver form", "Inactive drivers cannot be assigned", (t) => ({ route: "driver-" + t.d.d3 })),
  adminScreen("16", "Create or Update Driver", ["UC001", "UC003"], "Drivers", "Save, link or create vehicle", "Driver detail", "Licence number required; IC format 000000-00-0000", () => ({ route: "driverform" })),
  adminScreen("17", "Vehicles", ["UC006"], "Sidebar, Vehicles", "Search, open, Create Vehicle", "Vehicle detail", "Five approved categories", () => ({ route: "vehicles" })),
  adminScreen("18", "Vehicle detail", ["UC006", "UC007"], "Vehicles", "Edit, set status", "Vehicle form", "Roadtax expiry flagged", (t) => ({ route: "vehicle-" + t.v.v1 })),
  adminScreen("19", "Create or Update Vehicle", ["UC005", "UC007"], "Vehicles", "Save", "Vehicle detail", "Category, seats and luggage required", () => ({ route: "vehicleform" })),
  adminScreen("20", "Quotations", ["UC018"], "Sidebar, Quotations", "Filter, open", "Quotation detail", "Optional for both customer types", () => ({ route: "quotations" })),
  adminScreen("21", "Prepare Quotation", ["UC018"], "Booking detail", "Save draft, issue", "Quotation detail", "Amount equals the booking estimate; no surcharge", (t) => ({ route: "quoteform-" + t.b.pending })),
  adminScreen("22", "Quotation detail", ["UC018"], "Quotations", "Issue, view customer response", "Booking detail", "Superseded when the booking changes", (t) => ({ route: "quotation-" + t.q.issued })),
  adminScreen("23", "Business Documents", ["UC020", "UC021", "UC022"], "Sidebar, Documents", "Filter by type, open", "Invoice, Receipt, PO", "One receipt per invoice", () => ({ route: "documents" })),
  adminScreen("24", "Invoice detail", ["UC021"], "Documents, Trip detail", "Generate receipt, download", "Receipt", "Built from confirmed final charges", (t) => ({ route: "invoice-" + t.i.first })),
  adminScreen("25", "Receipt detail", ["UC022"], "Documents, Invoice", "View, download", "Documents", "Issued only after payment is confirmed outside the system", (t) => ({ route: "receipt-" + t.r.first })),
  adminScreen("26", "Purchase Order detail", ["UC020"], "Documents, Booking detail", "View record", "Booking detail", "Corporate only; Admin records an external PO", (t) => ({ route: "po-" + t.p.first })),
  adminScreen("27", "Pricing", ["UC025"], "Sidebar, Pricing", "Edit category rates, confirm", "Pricing history", "Super Admin only; no minimum fare; illustrative rates", () => ({ route: "pricing" })),
  adminScreen("28", "Admin Accounts", ["UC001", "UC002", "UC003"], "Sidebar, Admin Accounts", "Create, edit, deactivate", "Admin Accounts", "Super Admin only", () => ({ route: "admins" })),
  adminScreen("29", "Notifications", ["UC024"], "Bell, sidebar", "Mark read, open linked record", "Linked record", "Deep links open the related record", () => ({ route: "notifications" })),
  adminScreen("30", "Settings", [], "Sidebar, Settings", "View read-only settings", "—", "Read only", () => ({ route: "preferences" })),
  adminScreen("31", "Bookings, loading", ["UC009"], "State", "—", "—", "Loading state", () => ({ route: "bookings", state: "loading" })),
  adminScreen("32", "Bookings, empty", ["UC009"], "State", "—", "—", "Empty state", () => ({ route: "bookings", state: "empty" })),
  adminScreen("33", "Bookings, connection error", ["UC009"], "State", "Retry", "—", "Nothing is changed on error", () => ({ route: "bookings", state: "error" })),
  guestScreen("01", "Sign In", ["UC001"], "App launch", "Sign in, create account", "Customer Home or Driver Home", "One login, no role tabs; role comes from the account", () => mobileTarget(null, "login")),
  guestScreen("02", "Sign In, validation", [], "Submit empty form", "Fix fields", "Sign In", "Inline errors", () => mobileTarget(null, "login", { fe: { email: "Enter a valid email address.", pw: "Enter your password." } })),
  guestScreen("03", "Sign In, loading", [], "Submit", "Wait", "Home", "Button disabled while signing in", () => mobileTarget(null, "login", { email: "aisyah@example.com", busy: true })),
  guestScreen("04", "Sign In, wrong password", [], "Submit", "Retry", "Sign In", "Generic message", () => mobileTarget(null, "login", { email: "aisyah@example.com", err: "cred" })),
  guestScreen("05", "Sign In, inactive account", [], "Submit", "—", "Sign In", "Inactive accounts are blocked", () => mobileTarget(null, "login", { email: "driver13@example.com", err: "inactive" })),
  guestScreen("06", "Sign In, connection error", [], "Submit", "Retry", "Sign In", "Nothing is changed", () => mobileTarget(null, "login", { email: "aisyah@example.com", err: "conn" })),
  guestScreen("07", "Sign In, Admin account", [], "Submit", "—", "Sign In", "Admin accounts use the web portal", () => mobileTarget(null, "login", { email: "admin@example.com", err: "admin" })),
  guestScreen("08", "Create Account, Individual", ["UC001"], "Sign In", "Submit", "Registered", "Account starts Pending", () => mobileTarget(null, "register")),
  guestScreen("09", "Create Account, Corporate", ["UC001"], "Sign In", "Submit", "Registered", "Company name, address, contact person required", () => mobileTarget(null, "register", { type: "CORPORATE" })),
  guestScreen("10", "Create Account, validation", ["UC001"], "Submit", "Fix fields", "Create Account", "Inline errors", () => mobileTarget(null, "register", { bad: true })),
  guestScreen("11", "Registration submitted", ["UC001"], "After Create Account", "Back to Sign In", "Sign In", "Verification by Admin before the first booking", () => mobileTarget(null, "registered", { type: "INDIVIDUAL" })),
  customerScreen("01", "Home, verified", ["UC009", "UC024"], "Sign in; Home tab", "Create booking, open trip, respond to quotation, bell", "Create Booking, Booking detail, Quotation", "Bell opens the same inbox as the Notifications tab", (t) => mobileTarget(individualSession(t), "home")),
  customerScreen("02", "Home, pending verification", ["UC004"], "Sign in", "Wait", "—", "Booking disabled until verified", (t) => mobileTarget({ role: "CUSTOMER", id: t.c.priya }, "home")),
  customerScreen("03", "Home, rejected", ["UC004"], "Sign in", "Read reason", "—", "Reason from Admin shown", (t) => mobileTarget({ role: "CUSTOMER", id: t.c.hafizah }, "home")),
  customerScreen("04", "Home, no bookings", ["UC009"], "Empty state", "Create booking", "Create Booking", "Empty state", (t) => mobileTarget(individualSession(t), "home", {}, "empty")),
  customerScreen("05", "Home, loading", [], "State", "—", "—", "Skeleton", (t) => mobileTarget(individualSession(t), "home", {}, "loading")),
  customerScreen("06", "Home, connection error", [], "State", "Try again", "—", "Nothing is changed", (t) => mobileTarget(individualSession(t), "home", {}, "error")),
  customerScreen("07", "My Bookings, Upcoming", ["UC009"], "My Bookings tab", "Open booking", "Booking detail", "Pending, Assigned, In Progress", (t) => mobileTarget(individualSession(t), "bookings")),
  customerScreen("08", "My Bookings, Past", ["UC009"], "My Bookings tab", "Open booking", "Booking detail", "Completed, Cancelled, Rejected", (t) => mobileTarget(individualSession(t), "bookings", { tab: "past" })),
  customerScreen("09", "My Bookings, empty", ["UC009"], "Empty state", "Create booking", "Create Booking", "Empty state", (t) => mobileTarget(individualSession(t), "bookings", {}, "empty")),
  customerScreen("10", "Booking detail, Pending", ["UC009", "UC010", "UC011"], "My Bookings", "Edit, cancel", "Edit, Cancel", "Edit and cancel only while Pending; driver hidden", (t) => mobileTarget(individualSession(t), "bookingDetail", { id: t.b.pending })),
  customerScreen("11", "Booking detail, Assigned", ["UC009"], "My Bookings", "View driver and vehicle", "—", "Cannot cancel after assignment", (t) => mobileTarget(individualSession(t), "bookingDetail", { id: t.b.assigned })),
  customerScreen("12", "Booking detail, In Progress", ["UC009"], "My Bookings", "Track progress", "—", "Milestones from the driver", (t) => mobileTarget({ role: "CUSTOMER", id: t.c.daniel }, "bookingDetail", { id: t.b.inProgress })),
  customerScreen("13", "Booking detail, Completed", ["UC009", "UC023"], "My Bookings", "Open invoice and receipt", "Business Document", "Invoice after final charges; receipt after payment", (t) => mobileTarget(individualSession(t), "bookingDetail", { id: t.b.completedReceipt })),
  customerScreen("14", "Booking detail, Rejected", ["UC009"], "My Bookings", "Read reason", "—", "Reason from Admin", (t) => mobileTarget({ role: "CUSTOMER", id: t.c.daniel }, "bookingDetail", { id: t.b.rejected })),
  customerScreen("15", "Booking detail, Cancelled", ["UC009"], "My Bookings", "—", "—", "Reservation released", (t) => mobileTarget(individualSession(t), "bookingDetail", { id: t.b.cancelled })),
  customerScreen("16", "Cancel booking, confirmation", ["UC011"], "Booking detail", "Confirm, go back", "Cancel success", "Pending only", (t) => mobileTarget(individualSession(t), "bookingDetail", { id: t.b.pending, sheet: "cancel" })),
  customerScreen("17", "Cancel booking, success", ["UC011"], "Cancel confirmation", "Back", "My Bookings", "Reservation released", (t) => mobileTarget(individualSession(t), "cancelDone", { id: t.b.cancelled })),
  customerScreen("18", "Create Booking 1, Route", ["UC008"], "Plus button", "Search, pick on map, pick from list", "Step 2", "Map-first; locations from search or pins", (t) => mobileTarget(individualSession(t), "create", { preset: { pickupId: "klsentral", dropoffId: "klia1" } })),
  customerScreen("19", "Create Booking 2, Date and time", ["UC008"], "Step 1", "Date chips, 30-minute slots", "Step 3", "No past slots", (t) => mobileTarget(individualSession(t), "create", { step: 1, preset: bookingPreset })),
  customerScreen("20", "Create Booking 3, Passengers and luggage", ["UC008"], "Step 2", "Steppers, flight, special request", "Step 4", "Luggage units not shown to customers; flight only for airport trips", (t) => mobileTarget(individualSession(t), "create", { step: 2, preset: bookingPreset })),
  customerScreen("21", "Create Booking 4, Vehicle", ["UC008"], "Step 3", "Choose category", "Step 5", "Smallest suitable available is recommended; unavailable shown disabled", (t) => mobileTarget(individualSession(t), "create", { step: 3, preset: bookingPreset })),
  customerScreen("22", "Create Booking 5, Review", ["UC008"], "Step 4", "Optional quotation, optional PO (Corporate), submit", "Submitted", "No minimum fare; toll, parking and extra time on final invoice", (t) => mobileTarget(individualSession(t), "create", { step: 4, preset: { ...bookingPreset, category: "SEDAN" } })),
  customerScreen("23", "Create Booking, conflict", ["UC008"], "Submit", "Change date or vehicle", "Step 2 to 4", "Backend is authoritative; nothing is saved on failure", (t) => mobileTarget(individualSession(t), "create", { step: 3, fail: "No suitable Driver and Vehicle is available in this category. Change the pickup date or time.", preset: bookingPreset })),
  customerScreen("24", "Booking submitted", ["UC008"], "Submit", "View booking, Home", "Booking detail", "Status Pending", (t) => mobileTarget(individualSession(t), "bookingDone", { id: t.b.pending })),
  customerScreen("25", "Edit Booking", ["UC010"], "Booking detail", "Change and save", "Updated", "Pending only", (t) => mobileTarget(individualSession(t), "edit", { id: t.b.pending })),
  customerScreen("26", "Edit Booking, confirm change", ["UC010"], "Save", "Confirm", "Updated", "Fare or vehicle change needs confirmation; original kept on failure", (t) => mobileTarget(individualSession(t), "edit", { id: t.b.pending, step: 4, confirm: true, preset: { dropoffId: "klia2" } })),
  customerScreen("27", "Quotations", ["UC019"], "Profile", "Open quotation", "Quotation", "Draft quotations are not shown", (t) => mobileTarget(corporateSession(t), "quotations")),
  customerScreen("28", "Quotation, Issued", ["UC019"], "Home, Quotations", "Approve, reject, download", "Approved or rejected", "Amount equals the booking estimate", (t) => mobileTarget({ role: "CUSTOMER", id: t.c.seri }, "quotation", { id: t.q.issued })),
  customerScreen("29", "Approve quotation, confirm", ["UC019"], "Quotation", "Confirm", "Success", "—", (t) => mobileTarget({ role: "CUSTOMER", id: t.c.seri }, "quotation", { id: t.q.issued, sheet: "approve" })),
  customerScreen("30", "Reject quotation, reason", ["UC019"], "Quotation", "Enter reason, reject", "Success", "Reason required", (t) => mobileTarget({ role: "CUSTOMER", id: t.c.seri }, "quotation", { id: t.q.issued, sheet: "reject" })),
  customerScreen("31", "Quotation, Approved", ["UC019"], "Quotations", "—", "—", "Read only", (t) => mobileTarget(corporateSession(t), "quotation", { id: t.q.approved })),
  customerScreen("32", "Quotation, Rejected", ["UC019"], "Quotations", "—", "—", "Read only", (t) => mobileTarget({ role: "CUSTOMER", id: t.c.jason }, "quotation", { id: t.q.rejected })),
  customerScreen("33", "Business Documents", ["UC023"], "Profile, booking detail", "Filter, open", "Document", "Quotations, invoices, receipts", (t) => mobileTarget(corporateSession(t), "documents")),
  customerScreen("34", "Invoice", ["UC023"], "Business Documents", "Download (simulated)", "—", "Read only", (t) => mobileTarget(individualSession(t), "document", { kind: "invoice", id: t.i.aisyah })),
  customerScreen("35", "Receipt", ["UC023"], "Business Documents", "Download (simulated)", "—", "Issued after payment confirmed", (t) => mobileTarget(individualSession(t), "document", { kind: "receipt", id: t.r.aisyah })),
  customerScreen("36", "Business Documents, empty", ["UC023"], "Empty state", "—", "—", "Empty state", (t) => mobileTarget(individualSession(t), "documents", {}, "empty")),
  customerScreen("37", "Notification Inbox", ["UC024"], "Notifications tab, bell", "Open, mark all read", "Linked screen", "Deep link; unread badge", (t) => mobileTarget(individualSession(t), "notifications")),
  customerScreen("38", "Notification Inbox, empty", ["UC024"], "Empty state", "—", "—", "Empty state", (t) => mobileTarget(individualSession(t), "notifications", {}, "empty")),
  customerScreen("39", "Profile, Individual", ["UC002"], "Profile tab", "Update Account, Documents, Sign Out", "Update Account", "Verified badge", (t) => mobileTarget(individualSession(t), "profile")),
  customerScreen("40", "Profile, Corporate", ["UC002"], "Profile tab", "Update Account, Documents, Sign Out", "Update Account", "Company shown", (t) => mobileTarget(corporateSession(t), "profile")),
  customerScreen("41", "Update Account", ["UC003"], "Profile", "Save", "Success", "Email and company managed by Admin", (t) => mobileTarget(individualSession(t), "account")),
  customerScreen("42", "Update Account, validation", ["UC003"], "Save", "Fix", "Update Account", "Inline errors", (t) => mobileTarget(individualSession(t), "account", { bad: true })),
  customerScreen("43", "Update Account, success", ["UC003"], "Save", "Back", "Profile", "—", (t) => mobileTarget(individualSession(t), "account", { ok: true })),
  customerScreen("44", "Sign Out, confirmation", [], "Profile", "Confirm", "Sign In", "—", (t) => mobileTarget(individualSession(t), "profile", { out: true })),
  customerScreen("45", "Create Booking, not allowed", ["UC008"], "Plus button", "—", "—", "Only verified accounts can book", (t) => mobileTarget({ role: "CUSTOMER", id: t.c.priya }, "create")),
  driverScreen("01", "Home, next pickup", ["UC015", "UC016"], "Sign in", "Mark next milestone, open trip", "Trip detail", "Only one next action; confirmation before each", (t) => mobileTarget(driverSession(t.d.d3), "dhome")),
  driverScreen("02", "Home, no trips", ["UC015"], "Sign in", "—", "—", "Empty state", (t) => mobileTarget(driverSession(t.d.d12), "dhome")),
  driverScreen("03", "Home, confirm milestone", ["UC016"], "Home", "Confirm", "Home", "Milestones in order", (t) => mobileTarget(driverSession(t.d.d3), "dhome", { sheet: true })),
  driverScreen("04", "Home, inactive driver", ["UC016"], "Sign in", "—", "—", "Inactive drivers cannot act", (t) => mobileTarget(driverSession(t.d.d13), "dhome")),
  driverScreen("05", "Trips", ["UC015"], "Trips tab", "Open trip", "Trip detail", "Active trips only", (t) => mobileTarget(driverSession(t.d.d3), "dtrips")),
  driverScreen("06", "Trips, empty", ["UC015"], "Empty state", "—", "—", "Empty state", (t) => mobileTarget(driverSession(t.d.d3), "dtrips", {}, "empty")),
  driverScreen("07", "Trip detail, Assigned", ["UC015", "UC016"], "Trips, Home", "Next milestone", "—", "Six milestones", (t) => mobileTarget(driverSession(t.d.d3), "dtrip", { id: t.b.assigned })),
  driverScreen("08", "Trip detail, In Progress", ["UC015", "UC016", "UC017"], "Trips", "Upload proof", "Proof of Service", "Proof only after Arrived at Destination", (t) => mobileTarget(driverSession(t.d.d4), "dtrip", { id: t.b.inProgress })),
  driverScreen("09", "Proof of Service", ["UC017"], "Trip detail", "Take photo, choose from gallery", "Preview", "One mandatory image", (t) => mobileTarget(driverSession(t.d.d4), "proof", { id: t.b.inProgress })),
  driverScreen("10", "Proof, photo selected", ["UC017"], "Proof", "Upload", "Progress", "Synthetic image only", (t) => mobileTarget(driverSession(t.d.d4), "proof", { id: t.b.inProgress, picked: "camera" })),
  driverScreen("11", "Proof, uploading", ["UC017"], "Upload", "Wait", "Uploaded", "Progress bar", (t) => mobileTarget(driverSession(t.d.d4), "proof", { id: t.b.inProgress, picked: "camera", status: "up", percent: 60 })),
  driverScreen("12", "Proof, upload failed", ["UC017"], "Upload", "Retry", "Uploaded", "Retry keeps the photo", (t) => mobileTarget(driverSession(t.d.d4), "proof", { id: t.b.inProgress, picked: "camera", status: "fail", message: "Upload failed. Check your connection." })),
  driverScreen("13", "Complete Trip, proof gate", ["UC016"], "Trip detail", "Confirm", "Success", "Needs proof", (t) => mobileTarget(driverSession(t.d.d4), "dcomplete", { id: t.b.inProgress, sheet: true })),
  driverScreen("14", "Trip completed", ["UC016"], "Confirm", "Home", "Home", "Trip becomes Completed", (t) => mobileTarget(driverSession(t.d.d1), "dcomplete", { id: t.b.completedReceipt })),
  driverScreen("15", "History", ["UC015"], "History tab", "Open", "Trip detail", "Completed only", (t) => mobileTarget(driverSession(t.d.d1), "dhistory")),
  driverScreen("16", "History, empty", ["UC015"], "Empty state", "—", "—", "Empty state", (t) => mobileTarget(driverSession(t.d.d1), "dhistory", {}, "empty")),
  driverScreen("17", "Completed trip detail", ["UC015"], "History", "—", "—", "Read only", (t) => mobileTarget(driverSession(t.d.d1), "dtrip", { id: t.b.completedReceipt })),
  driverScreen("18", "Notification Inbox", ["UC024"], "Header bell", "Open, mark all read", "Linked trip", "Deep link", (t) => mobileTarget(driverSession(t.d.d3), "notifications")),
  driverScreen("19", "Profile", ["UC002"], "Profile tab", "Update Account, Licence, Vehicle, Sign Out", "Linked screens", "—", (t) => mobileTarget(driverSession(t.d.d3), "dprofile")),
  driverScreen("20", "Update Account", ["UC003"], "Profile", "Save", "Success", "Email managed by Admin", (t) => mobileTarget(driverSession(t.d.d3), "daccount")),
  driverScreen("21", "Licence information", ["UC003"], "Profile", "Replace image, save", "Success", "Licence number, expiry and image required", (t) => mobileTarget(driverSession(t.d.d3), "dlicence")),
  driverScreen("22", "Linked vehicle", ["UC006"], "Profile", "—", "—", "Managed by Admin", (t) => mobileTarget(driverSession(t.d.d3), "dvehicle")),
  driverScreen("23", "Linked vehicle, none", ["UC006"], "Profile", "—", "—", "No vehicle means no trips", (t) => mobileTarget(driverSession(t.d.d12), "dvehicle")),
  driverScreen("24", "Sign Out, confirmation", [], "Profile", "Confirm", "Sign In", "—", (t) => mobileTarget(driverSession(t.d.d3), "dprofile", { out: true })),
  driverScreen("25", "Home, loading", [], "State", "—", "—", "Skeleton", (t) => mobileTarget(driverSession(t.d.d3), "dhome", {}, "loading")),
  driverScreen("26", "Home, connection error", [], "State", "Try again", "—", "Nothing is changed", (t) => mobileTarget(driverSession(t.d.d3), "dhome", {}, "error"))];
function fixtures(t) {
  let a = (d) => t.customers.find((c) => c.email === d)?.id, e = { aisyah: a("aisyah@example.com"), nusantara: a("travel@nusantara.example.com"), priya: a("priya@example.com"), hafizah: a("hafizah@example.com"), daniel: a("daniel@example.com"), jason: a("jason@example.com"), seri: a("admin@seritek.example.com") }, r = (d, c, u = () => true) => t.bookings.find((h) => h.customerId === d && h.status === c && u(h))?.id, i = (d) => t.invoices.find((c) => t.bookings.find((u) => u.id === c.bookingId)?.customerId === d && !t.receipts.some((u) => u.invoiceId === c.id)) || t.invoices.find((c) => t.bookings.find((u) => u.id === c.bookingId)?.customerId === d), o = t.receipts.find((d) => t.bookings.find((c) => c.id === d.bookingId)?.customerId === e.aisyah) || t.receipts[0], n = (d, c) => t.quotations.find((u) => u.status === c && t.bookings.find((h) => h.id === u.bookingId)?.customerId === d)?.id, l = (d) => t.assignments.find((c) => c.driverId === d && c.status === "COMPLETED")?.bookingId;
  return { c: e, d: Object.fromEntries(t.drivers.map((d) => [d.id, d.id])), v: { v1: "v1" }, b: { pending: r(e.aisyah, "PENDING"), assigned: r(e.aisyah, "ASSIGNED"), inProgress: t.bookings.find((d) => d.status === "IN_PROGRESS")?.id, completed: t.invoices[0]?.bookingId || r(e.aisyah, "COMPLETED"), completedReceipt: o?.bookingId, rejected: r(e.daniel, "REJECTED"), cancelled: r(e.aisyah, "CANCELLED") }, q: { issued: n(e.seri, "ISSUED") || t.quotations.find((d) => d.status === "ISSUED")?.id, approved: n(e.nusantara, "APPROVED") || t.quotations.find((d) => d.status === "APPROVED")?.id, rejected: n(e.jason, "REJECTED") || t.quotations.find((d) => d.status === "REJECTED")?.id }, i: { first: t.invoices[0]?.id, aisyah: o?.invoiceId || i(e.aisyah)?.id }, r: { first: t.receipts[0]?.id, aisyah: o?.id }, p: { first: t.purchaseOrders[0]?.id } };
}
const overrides = {
  "A-11": { uc: ["UC015"], actions: "View milestones and proof" },
  "A-13": { name: "Individual Customer detail, Pending", actions: "Update, approve or reject with reason" },
  "A-16": { uc: ["UC001"], name: "Create Driver Account modal", actions: "Create Driver, then optionally register a vehicle" },
  "A-19": { name: "Create Vehicle modal", uc: ["UC005"] },
  "A-27": { actor: "Admin and Super Admin", actions: "View configured and unconfigured categories", next: "Edit rate", rules: "Rates shown are mock data." },
  "A-22": { rules: "Quotation revision after a booking change requires backend verification." },
  "B-01": { uc: [] },
  "A-28": { actor: "Super Admin", actions: "Create or edit Admin account", rules: "Super Admin manages Admin accounts." },
  "C-25": { rules: "Pending booking updates preserve the original on failure." },
  "C-23": { actions: "Submit to reproduce allocation conflict and retry" },
  "C-33": { rules: "Quotation, Invoice, Receipt and applicable Corporate Purchase Order." },
  "C-41": { name: "Individual Update Account", rules: "Full name and phone are editable." },
  "D-22": { uc: [], rules: "Supporting read-only profile feature. Confirm API authorization." },
  "D-23": { uc: [], rules: "Supporting profile empty state." }
};
for (const s of screens) Object.assign(s, overrides[s.id]);
const addAdmin = (id, name, uc, route, actor = "Admin") => {
  screens.push({ ...adminScreen(id, name, uc, "Design Board", name, "Return to list or detail", "Mock data", (x) => ({ route: route(x) })), actor });
};
addAdmin("34", "Update Driver Account modal", ["UC003"], (x) => "driverform-" + x.d.d3);
addAdmin("35", "Update Vehicle modal", ["UC007"], (x) => "vehicleform-" + x.v.v1);
addAdmin("36", "Create Admin Account modal", ["UC001"], () => "admins-create", "Super Admin");
addAdmin("37", "Update Admin Account modal", ["UC003"], () => "admins-a2", "Super Admin");
addAdmin("38", "Individual Customer detail, Verified", ["UC002"], (x) => "customer-" + x.c.aisyah);
addAdmin("39", "Corporate Customer detail, Verified", ["UC002"], (x) => "customer-" + x.c.nusantara);
addAdmin("40", "Individual Customer detail, Rejected", ["UC002"], (x) => "customer-" + x.c.hafizah);
addAdmin("41", "Update Individual Customer modal", ["UC003"], (x) => "customeredit-" + x.c.aisyah);
addAdmin("42", "Update Corporate Customer modal", ["UC003"], (x) => "customeredit-" + x.c.nusantara);
addAdmin("43", "Edit category rate modal", ["UC025"], () => "pricing-SEDAN");
addAdmin("44", "Rate validation", ["UC025"], () => "pricing-SEDAN-invalid");
addAdmin("45", "Rate confirmation", ["UC025"], () => "pricing-SEDAN-confirm");
addAdmin("46", "Rate updated", ["UC025"], () => "pricing-success");
addAdmin("47", "Paginated Customer list", ["UC002"], () => "customers");
addAdmin("48", "Configure an unconfigured category", ["UC025"], () => "pricing-VAN18");
screens.find((s) => s.id === "C-23").mk = (x) => mobileTarget(individualSession(x), "create", { step: 4, preset: bookingPreset, scenario: "conflict" });
const addCustomer = (id, name, uc, target) => screens.push(customerScreen(id, name, uc, "Design Board", name, "Continue in preview", "Mock data", target));
addCustomer("48", "Corporate Update Account", ["UC003"], (x) => mobileTarget(corporateSession(x), "account"));
addCustomer("49", "Corporate Purchase Order detail", ["UC023"], (x) => mobileTarget(x.poSession, "document", { kind: "po", id: x.p.first }));
addCustomer("50", "Corporate Purchase Order preview", ["UC023"], (x) => mobileTarget(x.poSession, "document", { kind: "po", id: x.p.first, preview: true }));
addCustomer("51", "No eligible vehicle", ["UC008"], (x) => mobileTarget(individualSession(x), "create", { step: 3, preset: { ...bookingPreset, pax: 15, luggage: { large: 12 } } }));
addCustomer("52", "Category pricing unconfigured", ["UC008"], (x) => mobileTarget(individualSession(x), "create", { step: 3, preset: bookingPreset }));
addCustomer("53", "Route calculation failure", ["UC008"], (x) => mobileTarget(individualSession(x), "create", { preset: bookingPreset, scenario: "route" }));
addCustomer("54", "Past pickup time", ["UC008"], (x) => mobileTarget(individualSession(x), "create", { step: 1, preset: { ...bookingPreset, dayOffset: 0, minutes: 0 }, scenario: "past" }));
addCustomer("55", "Booking update failed, Original preserved", ["UC010"], (x) => mobileTarget(individualSession(x), "edit", { id: x.b.pending, step: 4, scenario: "update-failure", fail: "The selected vehicle is no longer available." }));
addCustomer("56", "Corporate Business Documents", ["UC023"], (x) => mobileTarget(x.poSession, "documents", { tab: "po" }));
addCustomer("57", "Customer trip milestones", ["UC015"], (x) => mobileTarget(individualSession(x), "bookingDetail", { id: x.b.assigned }));
addCustomer("58", "Purchase Order access denied", ["UC023"], (x) => mobileTarget(individualSession(x), "document", { kind: "po", id: x.p.first }));
screens.push(
  { ...customerScreen("01", "Mobile component examples", [], "Design Board", "Open booking cards, badges and next-step controls", "My Bookings", "Live Customer components", (x) => mobileTarget(individualSession(x), "bookingDetail", { id: x.b.assigned })), id: "E-01", sec: "E" },
  { ...adminScreen("02", "Admin component and dialog examples", [], "Design Board", "Preview document, validation and modal controls", "Vehicles", "Live Admin components", (x) => ({ route: "vehicleform-" + x.v.v1 })), id: "E-02", sec: "E" }
);
function demoFixtures(state) {
  const data = fixtures(state);
  data.poSession = { role: "CUSTOMER", id: state.purchaseOrders[0]?.customerId || data.c.nusantara };
  return data;
}
export {
  demoFixtures,
  screens,
  sections
};
