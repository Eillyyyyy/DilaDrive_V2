package com.diladrive;

import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;

import com.diladrive.service.ReferenceNumbers;
import com.diladrive.service.ReferenceNumbers.Type;
import com.diladrive.service.RoutingService;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties={"diladrive.scheduling.buffer-minutes=15","server.address=127.0.0.1"})
@AutoConfigureMockMvc
@Import(Phase5IntegrationTest.RoutingFixture.class)
@EnabledIfEnvironmentVariable(named="DILADRIVE_RUN_DB_TESTS", matches="true")
class Phase5IntegrationTest {
    private static final javax.crypto.SecretKey KEY = Jwts.SIG.HS256.key().build();
    private static final Instant NOW = Instant.parse("2035-01-01T00:00:00Z");
    static final AtomicReference<Instant> TIME = new AtomicReference<>(NOW);

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ReferenceNumbers references;
    @Autowired ObjectMapper json;
    @Autowired org.springframework.transaction.PlatformTransactionManager transactionManager;
    @jakarta.persistence.PersistenceContext jakarta.persistence.EntityManager entityManager;
    @org.springframework.boot.test.web.server.LocalServerPort int port;
    UUID sedan;
    UUID mpv;
    UUID admin;
    UUID customer;
    @org.springframework.beans.factory.annotation.Value("${diladrive.files.root}") String proofRoot;
    @org.springframework.beans.factory.annotation.Value("${diladrive.files.max-bytes}") int maxImageBytes;

    @TestConfiguration(proxyBeanMethods=false)
    static class RoutingFixture {
        @Bean @Primary RoutingService deterministicRouting() {
            return (from, to) -> {
                if (from.latitude().compareTo(BigDecimal.valueOf(5)) == 0) {
                    TIME.set(Instant.parse("2035-01-01T03:00:01Z"));
                }
                var distance = from.latitude().compareTo(BigDecimal.valueOf(6)) == 0 ? "50.00" : "1.235";
                return new RoutingService.Route(new BigDecimal(distance), Duration.ofMinutes(45),
                        from.latitude().compareTo(BigDecimal.valueOf(4)) == 0);
            };
        }

        @Bean @Primary Clock fixedClock() {
            return new Clock() {
                @Override public ZoneId getZone() { return ZoneOffset.UTC; }
                @Override public Clock withZone(ZoneId zone) { return Clock.fixed(instant(), zone); }
                @Override public Instant instant() { return TIME.get(); }
            };
        }
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("GEOAPIFY_API_KEY", () -> "");
        registry.add("diladrive.security.jwt.secret-base64", () -> Base64.getEncoder().encodeToString(KEY.getEncoded()));
        registry.add("diladrive.security.jwt.issuer", () -> "diladrive-v2");
        registry.add("diladrive.security.jwt.audience", () -> "diladrive-v2-api");
    }

    @BeforeEach
    void setup() {
        TIME.set(NOW);
        sedan = db.queryForObject("SELECT id FROM vehicle_category WHERE name='Sedan'", UUID.class);
        mpv = db.queryForObject("SELECT id FROM vehicle_category WHERE name='MPV'", UUID.class);
        // Keep this disposable database independent of other stage fixtures.
        db.update("UPDATE vehicle SET status='INACTIVE' WHERE status='ACTIVE'");
        db.update("UPDATE vehicle_category SET rate_per_km=CASE WHEN id=? THEN 0.10 ELSE 0.20 END WHERE id IN (?,?)",
                sedan, sedan, mpv);
        admin = account("ADMIN", "ACTIVE");
        customer = customer("VERIFIED", "ACTIVE");
    }

    @Test
    void mapEndpointsRequireAnAuthenticatedVerifiedCustomerAndRejectInvalidCoordinates() throws Exception {
        String autocomplete = "/api/locations/autocomplete";
        mvc.perform(get(autocomplete).param("text", "KL Sentral")).andExpect(status().isUnauthorized());
        UUID driver = account("DRIVER", "ACTIVE");
        mvc.perform(get(autocomplete).param("text", "KL Sentral").header("Authorization", token(driver)))
                .andExpect(status().isForbidden());
        UUID pending = customer("PENDING", "ACTIVE");
        mvc.perform(get(autocomplete).param("text", "KL Sentral").header("Authorization", token(pending)))
                .andExpect(status().isConflict());
        mvc.perform(get(autocomplete).param("text", "KL").header("Authorization", token(customer)))
                .andExpect(status().isBadRequest());
        post("/api/locations/reverse", customer, Map.of("latitude", 91, "longitude", 101))
                .andExpect(status().isBadRequest());
        mvc.perform(get(autocomplete).param("text", "KL Sentral").header("Authorization", token(customer)))
                .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.detail").value("Map services are not configured"));
    }

    @org.junit.jupiter.api.AfterEach
    void unsetSyntheticRates() {
        db.update("UPDATE vehicle_category SET rate_per_km=NULL WHERE id IN (?,?)", sedan, mpv);
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {"ADMIN", "SUPER_ADMIN", "DRIVER", "CUSTOMER"})
    void phase8InboxIsRecipientScopedAndReadIsRepeatSafe(String role) throws Exception {
        UUID actor = account(role, "ACTIVE");
        UUID other = account(role, "ACTIVE");
        String inbox = "/api/notifications";
        mvc.perform(get(inbox).header("Authorization", token(actor))).andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isEmpty()).andExpect(jsonPath("$.total").value(0));
        assertEquals(0, http("GET", inbox + "/unread-count", actor, null, 200).get("unreadCount").asInt());
        UUID older = UUID.randomUUID();
        UUID low = UUID.randomUUID();
        UUID high = UUID.randomUUID();
        if (low.toString().compareTo(high.toString()) > 0) {
            UUID swap = low;
            low = high;
            high = swap;
        }
        UUID foreign = UUID.randomUUID();
        insertNotice(older, actor, NOW.minusSeconds(60), true);
        insertNotice(low, actor, NOW, false);
        insertNotice(high, actor, NOW, false);
        insertNotice(foreign, other, NOW, false);
        var first = http("GET", inbox + "?size=1", actor, null, 200);
        assertEquals(3, first.get("total").asInt());
        var item = first.get("items").get(0);
        assertEquals(high.toString(), item.get("id").asText());
        assertEquals("Fixture title", item.get("title").asText());
        assertEquals("Fixture message", item.get("message").asText());
        assertEquals(NOW.toString(), item.get("createdAt").asText());
        assertEquals("/trips/example", item.get("targetRoute").asText());
        assertFalse(item.get("read").asBoolean());
        assertEquals(low.toString(), http("GET", inbox + "?size=1&page=1", actor, null, 200)
                .get("items").get(0).get("id").asText());
        assertEquals(older.toString(), http("GET", inbox + "?size=1&page=2", actor, null, 200)
                .get("items").get(0).get("id").asText());
        assertEquals(2, http("GET", inbox + "/unread-count", actor, null, 200).get("unreadCount").asInt());
        String mark = inbox + "/" + high + "/read";
        mvc.perform(put(mark).header("Authorization", token(actor))).andExpect(status().isNoContent());
        TIME.set(NOW.plusSeconds(120));
        mvc.perform(put(mark).header("Authorization", token(actor))).andExpect(status().isNoContent());
        mvc.perform(put(inbox + "/" + foreign + "/read").header("Authorization", token(actor)))
                .andExpect(status().isNotFound());
        mvc.perform(put(inbox + "/" + UUID.randomUUID() + "/read").header("Authorization", token(actor)))
                .andExpect(status().isNotFound());
        var read = http("GET", inbox + "?size=1", actor, null, 200).get("items").get(0);
        assertTrue(read.get("read").asBoolean());
        assertEquals(NOW.toString(), read.get("readAt").asText());
        assertEquals(1, http("GET", inbox + "/unread-count", actor, null, 200).get("unreadCount").asInt());
        assertEquals(1, http("GET", inbox + "/unread-count", other, null, 200).get("unreadCount").asInt());
    }

    private void insertNotice(UUID id, UUID recipient, Instant time, boolean read) {
        db.update("""
                INSERT INTO notification(id,account_id,title,description,type,target_route,created_at,read_at)
                VALUES (?,?,'Fixture title','Fixture message','TRIP_ASSIGNED','/trips/example',?,?)
                """, id, recipient, java.sql.Timestamp.from(time), read ? java.sql.Timestamp.from(time) : null);
    }

    @Test
    void phase8RejectsInactiveAndUnauthenticatedNotificationRequests() throws Exception {
        UUID inactive = account("CUSTOMER", "INACTIVE");
        UUID id = UUID.randomUUID();
        insertNotice(id, inactive, NOW, false);
        String base = "/api/notifications";
        for (String path : List.of(base, base + "/unread-count")) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
            mvc.perform(get(path).header("Authorization", token(inactive))).andExpect(status().isUnauthorized());
        }
        mvc.perform(put(base + "/" + id + "/read")).andExpect(status().isUnauthorized());
        mvc.perform(put(base + "/" + id + "/read").header("Authorization", token(inactive)))
                .andExpect(status().isUnauthorized());
        assertNull(db.queryForObject("SELECT read_at FROM notification WHERE id=?", java.sql.Timestamp.class, id));
        mvc.perform(get(base).param("size", "101").header("Authorization", token(admin)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void phase8OldNotificationDoesNotGrantAccessAfterReassignment() throws Exception {
        UUID original = availableSedan();
        UUID booking = approved("2035-01-01T10:00");
        UUID driver = driverId(original);
        var before = http("GET", "/api/notifications", driver, null, 200).get("items").get(0);
        assertEquals("DRIVER_ASSIGNED", before.get("type").asText());
        String destination = before.get("targetRoute").asText();
        http("GET", "/api" + destination, driver, null, 200);
        UUID replacement = availableSedan();
        post("/api/bookings/" + booking + "/reassign", admin,
                Map.of("expectedAssignmentId", assignment(booking, "CONFIRMED"), "replacementVehicleId", replacement))
                .andExpect(status().isOk());
        var history = http("GET", "/api/notifications", driver, null, 200).get("items");
        assertTrue(java.util.stream.StreamSupport.stream(history.spliterator(), false)
                .anyMatch(item -> item.get("id").equals(before.get("id"))));
        http("GET", "/api" + destination, driver, null, 404);
        http("GET", "/api" + destination, driverId(replacement), null, 200);
    }

    @Test
    void referenceAllocationHandlesKualaLumpurRolloverAndParallelTransactions() throws Exception {
        var tx = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
        var before = Instant.parse("2077-12-31T15:59:59Z");
        var after = before.plusSeconds(1);
        tx.executeWithoutResult(status -> {
            for (var type : Type.values()) {
                assertEquals(type + "-77-0001", references.next(type, before));
                assertEquals(type + "-78-0001", references.next(type, after));
                assertEquals(type + "-77-0002", references.next(type, before));
            }
            status.setRollbackOnly();
        });
        var parallelYear = Instant.parse("2080-01-01T00:00:00Z");
        long prior = Boolean.TRUE.equals(db.queryForObject(
                "SELECT to_regclass('diladrive_ref_bk_2080') IS NOT NULL", Boolean.class))
                ? db.queryForObject("SELECT last_value FROM diladrive_ref_bk_2080", Long.class) : 0;
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var simultaneousStart = new java.util.concurrent.CountDownLatch(1);
            var results = new ArrayList<java.util.concurrent.Future<String>>();
            for (int i = 0; i < 16; i++) {
                results.add(pool.submit(() -> {
                    simultaneousStart.await();
                    return tx.execute(status -> references.next(Type.BK, parallelYear));
                }));
            }
            simultaneousStart.countDown();
            var unique = new HashSet<String>();
            for (var result : results) assertTrue(unique.add(result.get()));
        }
        var next = tx.execute(status -> references.next(Type.BK, parallelYear));
        assertEquals(String.format(Locale.ROOT, "BK-80-%04d", prior + 17), next);
        // The first allocation after an existing formatted reference reserves the occupied range.
        availableSedan();
        UUID booking = create(customer, sedan, "2035-01-01T10:00");
        tx.executeWithoutResult(status -> {
            db.update("UPDATE booking SET reference='BK-79-9999' WHERE id=?", booking);
            assertEquals("BK-79-10000", references.next(Type.BK, Instant.parse("2079-01-01T00:00:00Z")));
            status.setRollbackOnly();
        });
    }

    @Test
    void phase7QuotationDraftIssueAndRevision() throws Exception {
        vehicle(sedan, 4, 5, "ACTIVE", "ACTIVE", "2099-01-01", "2099-01-01");
        UUID booking = create(customer, sedan, "2035-01-01T10:00");
        var input = Map.of("validUntil", "2035-01-01T02:00:00Z", "terms", "Synthetic draft");
        String create = "/api/quotations?bookingId=" + booking;
        post(create, customer, input).andExpect(status().isForbidden());
        var draft = post(create, admin, input).andExpect(status().isCreated())
                .andExpect(jsonPath("$.amount").value(0.12)).andReturn();
        var draftBody = json.readTree(draft.getResponse().getContentAsByteArray());
        String id = draftBody.get("id").asText();
        String number = draftBody.get("number").asText();
        assertTrue(number.matches("QT-35-[0-9]{4,}"));
        mvc.perform(put("/api/quotations/" + id).header("Authorization", token(admin))
                .contentType("application/json").content(json.writeValueAsString(input)))
                .andExpect(status().isOk());
        post("/api/quotations/" + id + "/issue", admin, Map.of()).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ISSUED"))
                .andExpect(jsonPath("$.snapshot.company").value("Fadilah Transportation"));
        var originalSnapshot = db.queryForObject("SELECT snapshot::text FROM quotation WHERE id=?::uuid", String.class, id);
        var revision = post(create, admin, input).andExpect(status().isCreated()).andExpect(jsonPath("$.revision").value(2))
                .andExpect(jsonPath("$.number").value(number + "-R01")).andReturn();
        String revisionId = json.readTree(revision.getResponse().getContentAsByteArray()).get("id").asText();
        post("/api/quotations/" + revisionId + "/issue", admin, Map.of()).andExpect(status().isOk());
        post(create, admin, input).andExpect(status().isCreated())
                .andExpect(jsonPath("$.number").value(number + "-R02"));
        assertEquals("SUPERSEDED", db.queryForObject("SELECT status FROM quotation WHERE id=?::uuid", String.class, id));
        assertEquals(number, db.queryForObject("SELECT number FROM quotation WHERE id=?::uuid", String.class, id));
        assertEquals(originalSnapshot, db.queryForObject("SELECT snapshot::text FROM quotation WHERE id=?::uuid", String.class, id));
    }

    @Test
    void revisingALegacyQuotationPreservesItsOriginalNumberAndSnapshot() throws Exception {
        availableSedan();
        UUID booking = create(customer, sedan, "2035-01-01T10:00");
        String legacy = "QUO-" + UUID.randomUUID();
        UUID original = db.queryForObject("""
                INSERT INTO quotation(booking_id, number, status, amount, valid_until, issued_by, issued_at, snapshot)
                VALUES (?, ?, 'ISSUED', 0.12, '2035-01-01T02:00:00Z', ?, '2035-01-01T00:00:00Z', '{"legacy":true}')
                RETURNING id
                """, UUID.class, booking, legacy, admin);
        post("/api/quotations?bookingId=" + booking, admin, Map.of("validUntil", "2035-01-01T02:00:00Z"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.revision").value(2))
                .andExpect(jsonPath("$.number").value(org.hamcrest.Matchers.matchesPattern("QT-35-[0-9]{4,}-R01")));
        assertEquals(legacy + "|true", db.queryForObject(
                "SELECT number || '|' || (snapshot->>'legacy') FROM quotation WHERE id=?", String.class, original));
    }

    @Test
    void phase7QuotationResponseControlsBookingApproval() throws Exception {
        vehicle(sedan, 4, 5, "ACTIVE", "ACTIVE", "2099-01-01", "2099-01-01");
        UUID booking = create(customer, sedan, "2035-01-01T10:00");
        db.update("UPDATE booking SET quotation_required=true WHERE id=?", booking);
        var input = Map.of("validUntil", "2035-01-01T01:00:00Z");
        String first = quotationId(booking, input);
        post(first + "/response", customer, Map.of("decision", "APPROVE")).andExpect(status().isConflict());
        post(first + "/issue", admin, Map.of()).andExpect(status().isOk());
        post(first + "/response", customer("VERIFIED", "ACTIVE"), Map.of("decision", "APPROVE"))
                .andExpect(status().isNotFound());
        TIME.set(NOW.plusSeconds(3600));
        post(first + "/response", customer, Map.of("decision", "APPROVE")).andExpect(status().isConflict());
        mvc.perform(get(first).header("Authorization", token(customer))).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EXPIRED"));
        TIME.set(NOW);
        String rejected = quotationId(booking, input);
        post(rejected + "/issue", admin, Map.of()).andExpect(status().isOk());
        post(rejected + "/response", customer, Map.of("decision", "REJECT")).andExpect(status().isBadRequest());
        post(rejected + "/response", customer, Map.of("decision", "REJECT", "rejectionReason", "Synthetic reason"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REJECTED"));
        String decision = "/api/bookings/" + booking + "/decision";
        post(decision, admin, Map.of("decision", "APPROVE")).andExpect(status().isConflict());
        String actionable = quotationId(booking, input);
        post(actionable + "/issue", admin, Map.of()).andExpect(status().isOk());
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            java.util.concurrent.Callable<Integer> approve = () -> post(actionable + "/response", customer,
                    Map.of("decision", "APPROVE")).andReturn().getResponse().getStatus();
            var left = pool.submit(approve);
            var right = pool.submit(approve);
            assertEquals(List.of(200, 409), java.util.stream.Stream.of(left.get(), right.get()).sorted().toList());
        }
        assertEquals("PENDING", db.queryForObject("SELECT status FROM booking WHERE id=?", String.class, booking));
        post(decision, admin, Map.of("decision", "APPROVE")).andExpect(status().isOk());
    }

    private String quotationId(UUID booking, Map<String, String> input) throws Exception {
        var draft = post("/api/quotations?bookingId=" + booking, admin, input).andExpect(status().isCreated()).andReturn();
        return "/api/quotations/" + json.readTree(draft.getResponse().getContentAsByteArray()).get("id").asText();
    }

    @Test
    void phase7RecordsPrivateCorporatePurchaseOrderAndUnblocksBooking() throws Exception {
        vehicle(sedan, 4, 5, "ACTIVE", "ACTIVE", "2099-01-01", "2099-01-01");
        UUID booking = create(customer, sedan, "2035-01-01T10:00");
        byte[] pdf = syntheticPdf(false);
        recordOrder(booking, pdf).andExpect(status().isBadRequest());
        db.update("UPDATE customer SET customer_type='CORPORATE', company_name='Fixture', company_address='Address', contact_person='Person' WHERE account_id=?", customer);
        db.update("UPDATE booking SET po_required=true WHERE id=?", booking);
        String decision = "/api/bookings/" + booking + "/decision";
        post(decision, admin, Map.of("decision", "APPROVE")).andExpect(status().isConflict());
        recordOrder(booking, new byte[]{1, 2, 3}).andExpect(status().isBadRequest());
        recordOrder(booking, syntheticPdf(true)).andExpect(status().isBadRequest());
        UUID id = created(recordOrder(booking, pdf).andExpect(jsonPath("$.reference").value("SYN-001")));
        mvc.perform(get("/api/purchase-orders/" + id + "/pdf").param("download", "true")
                .header("Authorization", token(customer))).andExpect(status().isOk())
                .andExpect(content().bytes(pdf)).andExpect(header().string("Content-Type", "application/pdf"));
        mvc.perform(get("/api/purchase-orders/" + id + "/pdf").header("Authorization",
                token(customer("VERIFIED", "ACTIVE")))).andExpect(status().isNotFound());
        recordOrder(booking, pdf).andExpect(status().isConflict());
        post(decision, admin, Map.of("decision", "APPROVE")).andExpect(status().isOk());
    }

    private ResultActions recordOrder(UUID booking, byte[] pdf) throws Exception {
        var metadata = new org.springframework.mock.web.MockMultipartFile("metadata", "", "application/json",
                json.writeValueAsBytes(Map.of("reference", "SYN-001", "date", "2034-12-31", "amount", 0.12)));
        var document = new org.springframework.mock.web.MockMultipartFile("document", "order.pdf", "application/pdf", pdf);
        return mvc.perform(multipart("/api/purchase-orders").file(metadata).file(document)
                .param("bookingId", booking.toString()).header("Authorization", token(admin)));
    }

    private static byte[] syntheticPdf(boolean action) throws Exception {
        try (var doc = new org.apache.pdfbox.pdmodel.PDDocument(); var out = new java.io.ByteArrayOutputStream()) {
            doc.addPage(new org.apache.pdfbox.pdmodel.PDPage());
            if (action) {
                doc.getDocumentCatalog().setOpenAction(
                        new org.apache.pdfbox.pdmodel.interactive.action.PDActionJavaScript("app.alert('test');"));
            }
            doc.save(out);
            return out.toByteArray();
        }
    }

    @Test
    void phase7InvoiceRequiresConfirmedTripAndPreservesSnapshot() throws Exception {
        availableSedan();
        UUID booking = approved("2035-01-01T10:00");
        UUID trip = tripId(booking);
        String issue = "/api/invoices?tripId=" + trip;
        post(issue, customer, Map.of()).andExpect(status().isForbidden());
        post(issue, admin, Map.of()).andExpect(status().isConflict());
        completeTripForDocuments(booking, trip);
        post(issue, admin, Map.of()).andExpect(status().isConflict());
        confirmChargesForDocuments(trip);
        db.update("UPDATE vehicle_category SET rate_per_km=9.99 WHERE id=?", sedan);
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            java.util.concurrent.Callable<Integer> call = () -> post(issue, admin, Map.of())
                    .andReturn().getResponse().getStatus();
            var first = pool.submit(call);
            var second = pool.submit(call);
            assertEquals(List.of(201, 409), java.util.stream.Stream.of(first.get(), second.get()).sorted().toList());
        }
        assertEquals("3.49|3|3.00", db.queryForObject("""
                SELECT amount || '|' || (snapshot->>'extraMinutes') || '|' ||
                       CAST((snapshot->>'extraCharge') AS numeric(12,2))
                FROM invoice WHERE trip_id=?
                """, String.class, trip));
        assertEquals(1, db.queryForObject("SELECT count(*) FROM notification WHERE account_id=? AND type='INVOICE_GENERATED'",
                Integer.class, customer));
        assertThrows(org.springframework.dao.DataAccessException.class,
                () -> db.update("UPDATE invoice SET amount=99 WHERE trip_id=?", trip));
        post("/api/trips/" + trip + "/charges/confirm", admin, Map.of("tollFee", 0, "parkingFee", 0, "extraMinutes", 0))
                .andExpect(status().isConflict());
    }

    private void completeTripForDocuments(UUID booking, UUID trip) throws Exception {
        UUID driver = driverId(liveVehicle(booking, "CONFIRMED"));
        arriveDestination(trip, driver);
        uploadProof(trip, driver, Phase3IntegrationTest.image("image")).andExpect(status().isOk());
        milestone(trip, driver, "COMPLETED").andExpect(status().isOk());
    }

    private void confirmChargesForDocuments(UUID trip) throws Exception {
        post("/api/trips/" + trip + "/charges/confirm", admin,
                Map.of("tollFee", "0.125", "parkingFee", "0.235", "extraMinutes", 3)).andExpect(status().isOk());
    }

    @Test
    void phase7ReceiptRequiresFullExternalPaymentAndOneIssuance() throws Exception {
        availableSedan();
        UUID booking = approved("2035-01-01T10:00");
        UUID trip = tripId(booking);
        completeTripForDocuments(booking, trip);
        confirmChargesForDocuments(trip);
        UUID invoice = created(post("/api/invoices?tripId=" + trip, admin, Map.of()));
        String issue = "/api/receipts?invoiceId=" + invoice;
        var payment = Map.of("amountReceived", "3.49", "paymentMethod", "Transfer",
                "paymentDate", "2035-01-01T00:00:00Z", "paymentReference", "SYN-R-1");
        post("/api/receipts?invoiceId=" + UUID.randomUUID(), admin, payment).andExpect(status().isNotFound());
        post(issue, customer, payment).andExpect(status().isForbidden());
        var partial = new HashMap<>(payment);
        partial.put("amountReceived", "3.48");
        post(issue, admin, partial).andExpect(status().isBadRequest());
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            java.util.concurrent.Callable<Integer> call = () -> post(issue, admin, payment)
                    .andReturn().getResponse().getStatus();
            var first = pool.submit(call);
            var second = pool.submit(call);
            assertEquals(List.of(201, 409), java.util.stream.Stream.of(first.get(), second.get()).sorted().toList());
        }
        assertEquals("3.49|3.49|SYN-R-1", db.queryForObject("""
                SELECT i.amount || '|' || r.amount_received || '|' || r.payment_reference
                FROM invoice i JOIN receipt r ON r.invoice_id=i.id WHERE i.id=?
                """, String.class, invoice));
        assertEquals(1, db.queryForObject("SELECT count(*) FROM notification WHERE account_id=? AND type='RECEIPT_GENERATED'",
                Integer.class, customer));
        assertThrows(org.springframework.dao.DataAccessException.class,
                () -> db.update("UPDATE receipt SET amount_received=99 WHERE invoice_id=?", invoice));
    }

    @Test
    void phase7BusinessDocumentsHttpFiltersAccessAndPdfSnapshots() throws Exception {
        availableSedan();
        db.update("UPDATE customer SET customer_type='CORPORATE', company_name='Synthetic Transport Buyer', company_address='Example', contact_person='Test' WHERE account_id=?", customer);
        db.update("UPDATE account SET full_name='Synthetic Customer Before' WHERE id=?", customer);
        UUID booking = create(customer, sedan, "2035-01-01T10:00");
        String reference = db.queryForObject("SELECT reference FROM booking WHERE id=?", String.class, booking);
        assertTrue(reference.matches("BK-35-[0-9]{4,}"));
        var quotationInput = Map.of("validUntil", "2035-01-01T01:59:00Z", "terms", "Synthetic terms");
        var quote = http("POST", "/api/quotations?bookingId=" + booking, admin, quotationInput, 201);
        String quoteId = quote.get("id").asText();
        String quoteNumber = quote.get("number").asText();
        String quotePath = "/api/quotations/" + quoteId;
        String base = "/api/business-documents";
        UUID other = customer("VERIFIED", "ACTIVE");
        UUID driverRole = account("DRIVER", "ACTIVE");
        assertEquals(0, http("GET", base + "?reference=" + reference, customer, null, 200).get("total").asInt());
        http("GET", base + "/QUOTATION/" + quoteId, customer, null, 404);
        http("POST", quotePath + "/issue", admin, null, 200);
        http("POST", quotePath + "/response", customer, Map.of("decision", "APPROVE"), 200);
        byte[] originalPo = syntheticPdf(false);
        String orderId = recordOrderHttp(booking, originalPo);
        http("POST", "/api/bookings/" + booking + "/decision", admin, Map.of("decision", "APPROVE"), 200);
        UUID trip = tripId(booking);
        completeTripForDocuments(booking, trip);
        confirmChargesForDocuments(trip);
        var invoiceData = http("POST", "/api/invoices?tripId=" + trip, admin, null, 201);
        String invoice = invoiceData.get("id").asText();
        String invoiceNumber = invoiceData.get("number").asText();
        assertTrue(invoiceNumber.matches("INV-35-[0-9]{4,}"));
        var receiptData = http("POST", "/api/receipts?invoiceId=" + invoice, admin,
                Map.of("amountReceived", 3.49, "paymentMethod", "Transfer",
                        "paymentDate", "2035-01-01T00:00:00Z", "paymentReference", "SYN-BANK",
                        "remarks", "Internal administration note"), 201);
        String receipt = receiptData.get("id").asText();
        String receiptNumber = receiptData.get("number").asText();
        assertTrue(receiptNumber.matches("RCT-35-[0-9]{4,}"));
        assertEquals(invoice, http("GET", base + "?documentReference=" + invoiceNumber.toLowerCase(Locale.ROOT),
                customer, null, 200).get("items").get(0).get("id").asText());
        assertEquals(reference, http("GET", "/api/trips?bookingId=" + booking, customer, null, 200)
                .get("items").get(0).get("bookingReference").asText());
        assertEquals(4, http("GET", base + "?bookingId=" + booking, customer, null, 200).get("total").asInt());
        assertTrue(db.queryForObject("""
                SELECT description LIKE ? FROM notification WHERE account_id=? AND type='RECEIPT_GENERATED'
                """, Boolean.class, "%" + receiptNumber + "%" + reference + "%", customer));
        db.update("UPDATE account SET full_name='Synthetic Customer After' WHERE id=?", customer);
        var page = http("GET", base + "?reference=" + reference + "&size=2", customer, null, 200);
        String legacyReference = "BK-" + UUID.randomUUID();
        db.update("UPDATE booking SET legacy_reference=? WHERE id=?", legacyReference, booking);
        assertEquals(reference, http("GET", "/api/bookings?reference=" + legacyReference,
                customer, null, 200).get("items").get(0).get("reference").asText());
        assertEquals(reference, http("GET", "/api/trips?reference=" + legacyReference,
                customer, null, 200).get("items").get(0).get("bookingReference").asText());
        assertEquals(4, http("GET", base + "?reference=" + legacyReference, customer, null, 200).get("total").asInt());
        assertEquals(2, page.get("items").size());
        assertEquals(4, page.get("total").asInt());
        assertEquals(2, http("GET", base + "?reference=" + reference + "&size=2&page=1",
                customer, null, 200).get("items").size());
        assertEquals(invoice, http("GET", base + "?type=INVOICE&reference=" + reference
                + "&from=2035-01-01&to=2035-01-01", customer, null, 200).get("items").get(0).get("id").asText());
        assertEquals(0, http("GET", base + "?reference=" + reference + "&to=2034-12-31", customer, null, 200)
                .get("total").asInt());
        assertEquals(0, http("GET", base + "?reference=" + reference, other, null, 200).get("total").asInt());
        http("GET", base, driverRole, null, 403);
        http("GET", base + "/INVOICE/" + invoice, other, null, 404);
        assertEquals("Synthetic Customer Before", http("GET", base + "/INVOICE/" + invoice, customer, null, 200)
                .get("document").get("snapshot").get("customer").asText());
        assertTrue(http("GET", base + "/RECEIPT/" + receipt, customer, null, 200).get("document").get("remarks").isNull());
        inspectPdf("quotation", documentHttp(base + "/QUOTATION/" + quoteId + "/pdf", customer, 200),
                quoteNumber, reference, "Synthetic Customer Before", "Synthetic Transport Buyer", "QUOTED TOTAL", "RM 0.12");
        inspectPdf("invoice", documentHttp(base + "/INVOICE/" + invoice + "/pdf?download=true", customer, 200),
                invoiceNumber, reference, "Synthetic Customer Before", "Actual toll", "0.13",
                "Extra charge", "3.00", "RM 3.49");
        inspectPdf("receipt", documentHttp(base + "/RECEIPT/" + receipt + "/pdf", admin, 200),
                "Synthetic Customer Before", "TOTAL RECEIVED", "RM 3.49", "SYN-BANK");
        assertArrayEquals(originalPo, documentHttp(base + "/PURCHASE_ORDER/" + orderId + "/pdf", customer, 200));
        documentHttp(base + "/PURCHASE_ORDER/" + orderId + "/pdf", other, 404);
        documentHttp(base + "/RECEIPT/" + receipt + "/pdf", driverRole, 403);
    }

    private String recordOrderHttp(UUID booking, byte[] bytes) throws Exception {
        String boundary = "diladrive-" + UUID.randomUUID();
        var start = ("--" + boundary + "\r\nContent-Disposition: form-data; name=\"metadata\"\r\n"
                + "Content-Type: application/json\r\n\r\n"
                + "{\"reference\":\"SYN-PO-1\",\"date\":\"2034-12-31\",\"amount\":0.12}\r\n"
                + "--" + boundary + "\r\nContent-Disposition: form-data; name=\"document\"; filename=\"order.pdf\"\r\n"
                + "Content-Type: application/pdf\r\n\r\n").getBytes(java.nio.charset.StandardCharsets.UTF_8);
        var end = ("\r\n--" + boundary + "--\r\n").getBytes(java.nio.charset.StandardCharsets.UTF_8);
        var request = java.net.http.HttpRequest.newBuilder(java.net.URI.create("http://127.0.0.1:" + port
                        + "/api/purchase-orders?bookingId=" + booking))
                .header("Authorization", token(admin)).header("Content-Type", "multipart/form-data; boundary=" + boundary)
                .timeout(Duration.ofSeconds(10))
                .POST(java.net.http.HttpRequest.BodyPublishers.ofByteArrays(List.of(start, bytes, end))).build();
        try (var client = java.net.http.HttpClient.newHttpClient()) {
            var response = client.send(request, java.net.http.HttpResponse.BodyHandlers.ofString());
            assertEquals(201, response.statusCode(), response::body);
            return json.readTree(response.body()).get("id").asText();
        }
    }

    private byte[] documentHttp(String path, UUID actor, int expected) throws Exception {
        var request = java.net.http.HttpRequest.newBuilder(java.net.URI.create("http://127.0.0.1:" + port + path))
                .header("Authorization", token(actor)).timeout(Duration.ofSeconds(10)).GET().build();
        try (var client = java.net.http.HttpClient.newHttpClient()) {
            var response = client.send(request, java.net.http.HttpResponse.BodyHandlers.ofByteArray());
            assertEquals(expected, response.statusCode());
            if (expected == 200) {
                assertEquals("application/pdf", response.headers().firstValue("Content-Type").orElseThrow());
                assertTrue(response.headers().firstValue("Content-Disposition").orElseThrow()
                        .startsWith(path.contains("download=true") ? "attachment" : "inline"));
            }
            return response.body();
        }
    }

    private static void inspectPdf(String type, byte[] bytes, String... expected) throws Exception {
        try (var document = org.apache.pdfbox.Loader.loadPDF(bytes)) {
            var text = new org.apache.pdfbox.text.PDFTextStripper().getText(document);
            assertTrue(text.contains("FADILAH") && text.contains(
                    type.equals("invoice") ? "TRANSPORTION" : "TRANSPORTATION"));
            assertFalse(text.contains("Provisional template"));
            for (var field : expected) assertTrue(text.contains(field), text);
            assertFalse(text.contains("Synthetic Customer After"));
            String location = System.getenv("DILADRIVE_PHASE7_SAMPLES_DIR");
            if (location != null && !location.isBlank()) {
                var root = java.nio.file.Files.createDirectories(java.nio.file.Path.of(location));
                java.nio.file.Files.write(root.resolve(type + ".pdf"), bytes);
                javax.imageio.ImageIO.write(new org.apache.pdfbox.rendering.PDFRenderer(document).renderImage(0),
                        "png", root.resolve(type + ".png").toFile());
            }
        }
    }

    @Test
    void phase7RollsBackPurchaseOrderFileRowAndNotificationTogether() throws Exception {
        availableSedan();
        db.update("UPDATE customer SET customer_type='CORPORATE', company_name='Fixture', company_address='Address', contact_person='Person' WHERE account_id=?", customer);
        UUID booking = create(customer, sedan, "2035-01-01T10:00");
        byte[] pdf = syntheticPdf(false);
        var stored = new AtomicReference<java.nio.file.Path>();
        var transaction = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
        transaction.executeWithoutResult(state -> {
            try {
                UUID id = created(recordOrder(booking, pdf));
                var key = db.queryForObject("SELECT document_url FROM purchase_order WHERE id=?", String.class, id);
                stored.set(java.nio.file.Path.of(proofRoot).resolve(key));
                assertArrayEquals(pdf, java.nio.file.Files.readAllBytes(stored.get()));
                entityManager.flush();
                assertEquals(1, purchaseOrderNoticeCount());
                state.setRollbackOnly();
            } catch (Exception exception) {
                throw new IllegalStateException(exception);
            }
        });
        assertFalse(java.nio.file.Files.exists(stored.get()));
        assertEquals(0, purchaseOrderNoticeCount());
        assertEquals(0, db.queryForObject("SELECT count(*) FROM purchase_order WHERE booking_id=?", Integer.class, booking));
        recordOrder(booking, pdf).andExpect(status().isCreated());
    }

    private int purchaseOrderNoticeCount() {
        return db.queryForObject("SELECT count(*) FROM notification WHERE account_id=? AND type='PURCHASE_ORDER_RECORDED'",
                Integer.class, customer);
    }

    @Test
    void estimatesThenPersistsTrustedSnapshotsAndOneHold() throws Exception {
        vehicle(sedan, 4, 5, "ACTIVE", "ACTIVE", "2099-01-01", "2099-01-01");
        UUID alternative = vehicle(mpv, 5, 5, "ACTIVE", "ACTIVE", "2099-01-01", "2099-01-01");
        long before = count("booking");
        post("/api/bookings/estimate", customer, input(null, "2035-01-01T10:00"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.recommendedCategoryId").value(sedan.toString()))
                .andExpect(jsonPath("$.distanceKm").value(1.24)).andExpect(jsonPath("$.luggagePoints").value(3));
        assertEquals(before, count("booking"));
        UUID booking = create(customer, mpv, "2035-01-01T10:00");
        assertEquals("1.24|0.20|0.25|15|PENDING", db.queryForObject("""
                SELECT distance_km || '|' || rate_snapshot || '|' || estimated_fare || '|' || buffer_minutes || '|' || status
                FROM booking WHERE id=?
                """, String.class, booking));
        assertEquals(alternative, db.queryForObject("SELECT vehicle_id FROM assignment WHERE booking_id=? AND status='HELD'", UUID.class, booking));
        assertEquals(60L, db.queryForObject("SELECT EXTRACT(epoch FROM reserved_until-reserved_from)/60 FROM assignment WHERE booking_id=?", Long.class, booking));
        assertTrue(db.queryForObject("SELECT EXISTS(SELECT 1 FROM notification WHERE account_id=? AND type='BOOKING_CREATED' AND target_route=?)",
                Boolean.class, admin, "/bookings/" + booking));
    }

    @Test
    void recommendsSmallestEligibleCategoryAcrossAllPassengerBands() throws Exception {
        var limits = List.of(4, 5, 8, 11, 15);
        var ids = db.queryForList("SELECT id FROM vehicle_category ORDER BY max_passengers", UUID.class);
        assertEquals(limits, db.queryForList("SELECT max_passengers FROM vehicle_category ORDER BY max_passengers", Integer.class));
        var vehicles = new java.util.ArrayList<UUID>();
        db.update("UPDATE vehicle_category SET rate_per_km=2.00");
        try {
            for (int index = 0; index < ids.size(); index++) {
                vehicles.add(vehicle(ids.get(index), limits.get(index), index == 0 ? 4 : 8,
                        "ACTIVE", "ACTIVE", "2099-01-01", "2099-01-01"));
            }
            var request = input(null, "2035-01-01T10:00");
            int first = 1;
            for (int index = 0; index < ids.size(); index++) {
                for (int passengers = first; passengers <= limits.get(index); passengers++) {
                    request.put("passengers", passengers);
                    post("/api/bookings/estimate", customer, request).andExpect(status().isOk())
                            .andExpect(jsonPath("$.recommendedCategoryId").value(ids.get(index).toString()));
                }
                first = limits.get(index) + 1;
            }
            request.put("passengers", 16);
            post("/api/bookings/estimate", customer, request).andExpect(status().isOk())
                    .andExpect(jsonPath("$.categories").isEmpty());
            request.put("passengers", 1);
            request.put("luggage", Map.of("small", 0, "medium", 1, "large", 1));
            post("/api/bookings/estimate", customer, request).andExpect(status().isOk())
                    .andExpect(jsonPath("$.recommendedCategoryId").value(mpv.toString()));
            request.put("luggage", Map.of("small", 9, "medium", 0, "large", 0));
            post("/api/bookings/estimate", customer, request).andExpect(status().isOk())
                    .andExpect(jsonPath("$.categories").isEmpty());
            request.put("luggage", Map.of("small", 1, "medium", 0, "large", 0));
            db.update("UPDATE vehicle SET status='MAINTENANCE' WHERE id=?", vehicles.getFirst());
            post("/api/bookings/estimate", customer, request).andExpect(status().isOk())
                    .andExpect(jsonPath("$.recommendedCategoryId").value(mpv.toString()));
            db.update("UPDATE vehicle_category SET rate_per_km=NULL WHERE id=?", mpv);
            post("/api/bookings/estimate", customer, request).andExpect(status().isOk())
                    .andExpect(jsonPath("$.recommendedCategoryId").value(ids.get(2).toString()));
        } finally {
            db.update("UPDATE vehicle_category SET rate_per_km=NULL");
        }
    }

    @Test
    void rejectsIneligibleCustomersInvalidInputsAndUnsuitableResources() throws Exception {
        var sample = input(sedan, "2035-01-01T10:00");
        post("/api/bookings", customer("PENDING", "ACTIVE"), sample).andExpect(status().isConflict());
        post("/api/bookings", customer("REJECTED", "ACTIVE"), sample).andExpect(status().isConflict());
        post("/api/bookings", customer("VERIFIED", "INACTIVE"), sample).andExpect(status().isUnauthorized());
        post("/api/bookings", admin, sample).andExpect(status().isForbidden());
        post("/api/bookings", customer, input(sedan, "2035-01-01T10:01")).andExpect(status().isBadRequest());
        post("/api/bookings", customer, input(sedan, "2034-12-31T10:00")).andExpect(status().isBadRequest());
        sample.put("estimatedFare", 999); // Strict JSON rejects even a plausible client-calculated price.
        post("/api/bookings", customer, sample).andExpect(status().isBadRequest());
        sample.remove("estimatedFare");
        sample.put("flight", Map.of("number","TEST","at","2035-01-01T09:00"));
        post("/api/bookings", customer, sample).andExpect(status().isBadRequest());
        sample.remove("flight");
        sample.put("purchaseOrderRequired", true);
        post("/api/bookings", customer, sample).andExpect(status().isBadRequest());
        sample.remove("purchaseOrderRequired");

        vehicle(sedan, 4, 5, "INACTIVE", "ACTIVE", "2099-01-01", "2099-01-01");
        vehicle(sedan, 4, 5, "ACTIVE", "INACTIVE", "2099-01-01", "2099-01-01");
        vehicle(sedan, 4, 5, "ACTIVE", "ACTIVE", "2034-12-31", "2099-01-01");
        vehicle(sedan, 4, 5, "ACTIVE", "ACTIVE", "2099-01-01", "2034-12-31");
        vehicle(sedan, 1, 5, "ACTIVE", "ACTIVE", "2099-01-01", "2099-01-01");
        vehicle(sedan, 4, 2, "ACTIVE", "ACTIVE", "2099-01-01", "2099-01-01");
        post("/api/bookings", customer, sample).andExpect(status().isConflict());
        db.update("UPDATE vehicle_category SET rate_per_km=NULL WHERE id=?", sedan);
        post("/api/bookings", customer, sample).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("The selected category has no configured rate"));
    }

    @Test
    void concurrentSubmissionsReserveOnlyOnePairAndPermitAdjacentWindow() throws Exception {
        UUID resource = vehicle(sedan, 4, 5, "ACTIVE", "ACTIVE", "2099-01-01", "2099-01-01");
        UUID other = customer("VERIFIED", "ACTIVE");
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var first = executor.submit(() -> post("/api/bookings", customer, input(sedan, "2035-01-01T10:00"))
                    .andReturn().getResponse().getStatus());
            var second = executor.submit(() -> post("/api/bookings", other, input(sedan, "2035-01-01T10:00"))
                    .andReturn().getResponse().getStatus());
            assertEquals(List.of(201, 409), java.util.stream.Stream.of(first.get(), second.get()).sorted().toList());
        }
        post("/api/bookings", other, input(sedan, "2035-01-01T10:30")).andExpect(status().isConflict());
        create(other, sedan, "2035-01-01T11:00");
        assertEquals(2, db.queryForObject("SELECT count(*) FROM assignment WHERE vehicle_id=? AND status='HELD'", Integer.class, resource));
    }

    UUID create(UUID actor, UUID category, String pickup) throws Exception {
        var result = post("/api/bookings", actor, input(category, pickup)).andExpect(status().isCreated()).andReturn();
        return UUID.fromString(json.readTree(result.getResponse().getContentAsByteArray()).get("id").asText());
    }

    @Test
    void readsOnlyOwnedBookingsAndSupportsAdminCalendarFilters() throws Exception {
        vehicle(sedan,4,5,"ACTIVE","ACTIVE","2099-01-01","2099-01-01");
        var id = create(customer, sedan, "2035-01-01T10:00");
        var other = customer("VERIFIED", "ACTIVE");
        String reference = db.queryForObject("SELECT reference FROM booking WHERE id=?", String.class,id);
        mvc.perform(get("/api/bookings/" + id).header("Authorization",token(customer))).andExpect(status().isOk())
                .andExpect(jsonPath("$.reference").value(reference))
                .andExpect(jsonPath("$.assignedResource").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.assignment").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.createdAt").isNotEmpty());
        mvc.perform(get("/api/bookings").header("Authorization",token(customer)).param("reference",reference))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].assignment").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.items[0].assignedResource").value(org.hamcrest.Matchers.nullValue()));
        mvc.perform(get("/api/bookings/" + id).header("Authorization",token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignment.status").value("HELD"))
                .andExpect(jsonPath("$.assignment.resource.driverId").isNotEmpty())
                .andExpect(jsonPath("$.assignment.resource.vehicleId").isNotEmpty())
                .andExpect(jsonPath("$.assignment.reservedFrom").isNotEmpty())
                .andExpect(jsonPath("$.assignment.reservedUntil").isNotEmpty())
                .andExpect(jsonPath("$.assignment.confirmedAt").value(org.hamcrest.Matchers.nullValue()));
        mvc.perform(get("/api/bookings/" + id).header("Authorization",token(other))).andExpect(status().isNotFound());
        mvc.perform(get("/api/bookings").header("Authorization",token(other))).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0));
        mvc.perform(get("/api/bookings").header("Authorization",token(admin)).param("reference",reference)
                        .param("from","2035-01-01").param("to","2035-01-01").param("status","PENDING").param("size","1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].id").value(id.toString()))
                .andExpect(jsonPath("$.items[0].assignment.status").value("HELD"))
                .andExpect(jsonPath("$.items[0].createdAt").isNotEmpty());
        mvc.perform(get("/api/bookings/" + id).header("Authorization",token(account("DRIVER","ACTIVE"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void replacesPendingHoldAtomicallyAndRequiresAcceptanceForChangesInFare() throws Exception {
        UUID oldVehicle = vehicle(sedan,4,5,"ACTIVE","ACTIVE","2099-01-01","2099-01-01");
        UUID newVehicle = vehicle(mpv,5,5,"ACTIVE","ACTIVE","2099-01-01","2099-01-01");
        UUID booking = create(customer, sedan, "2035-01-01T10:00");
        UUID other = customer("VERIFIED","ACTIVE");
        create(other, sedan, "2035-01-01T11:00");
        var path = "/api/bookings/" + booking;
        post(path + "/estimate", customer, input(sedan,"2035-01-01T10:00")).andExpect(status().isOk())
                .andExpect(jsonPath("$.recommendedCategoryId").value(sedan.toString()));
        send("PUT",path,other,Map.of("booking",input(sedan,"2035-01-01T10:00"))).andExpect(status().isNotFound());
        send("PUT",path,customer,Map.of("booking",input(sedan,"2035-01-01T11:00"))).andExpect(status().isConflict());
        assertEquals(oldVehicle, liveVehicle(booking, "HELD"));
        var replacement = input(mpv,"2035-01-01T11:00");
        send("PUT",path,customer,Map.of("booking",replacement)).andExpect(status().isConflict());
        assertEquals(oldVehicle, liveVehicle(booking, "HELD"));
        send("PUT",path,customer,Map.of("booking",replacement,
                "acceptance",Map.of("categoryId",mpv,"estimatedFare",0.25))).andExpect(status().isOk());
        assertEquals(newVehicle,liveVehicle(booking, "HELD"));
        assertEquals(1, db.queryForObject("SELECT count(*) FROM assignment WHERE booking_id=? AND status='RELEASED'",Integer.class,booking));
        assertEquals("0.25",db.queryForObject("SELECT CAST(estimated_fare AS text) FROM booking WHERE id=?",String.class,booking));
    }

    @Test
    void cancelsPendingBookingOnceAndReleasesItsReservation() throws Exception {
        UUID vehicle = vehicle(sedan,4,5,"ACTIVE","ACTIVE","2099-01-01","2099-01-01");
        UUID booking = create(customer, sedan, "2035-01-01T10:00");
        UUID other = customer("VERIFIED","ACTIVE");
        String path = "/api/bookings/" + booking + "/cancel";
        post(path,other,Map.of()).andExpect(status().isNotFound());
        post(path,customer,Map.of()).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED"));
        assertEquals(vehicle, liveVehicle(booking,"RELEASED"));
        post(path,customer,Map.of()).andExpect(status().isConflict());
        assertEquals(vehicle,liveVehicle(create(other,sedan,"2035-01-01T10:00"),"HELD"));
        assertEquals(1, db.queryForObject("""
                SELECT count(*) FROM notification WHERE account_id=? AND type='BOOKING_CANCELLED' AND target_route=?
                """, Integer.class, admin, "/bookings/" + booking));
    }

    @Test
    void confirmsSameHoldAndCreatesExactlyOneTripWithNotifications() throws Exception {
        UUID originalVehicle = vehicle(sedan,4,5,"ACTIVE","ACTIVE","2099-01-01","2099-01-01");
        UUID booking = create(customer,sedan,"2035-01-01T10:00");
        UUID hold = assignment(booking,"HELD");
        String path = "/api/bookings/" + booking;
        post(path + "/decision",customer,Map.of("decision","APPROVE")).andExpect(status().isForbidden());
        post(path + "/decision",admin,Map.of("decision","APPROVE")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ASSIGNED"))
                .andExpect(jsonPath("$.assignedResource.vehicleId").value(originalVehicle.toString()))
                .andExpect(jsonPath("$.assignment.confirmedAt").isNotEmpty());
        assertEquals(hold, assignment(booking,"CONFIRMED"));
        assertEquals(hold,db.queryForObject("SELECT assignment_id FROM trip WHERE booking_id=? AND status='ASSIGNED'",UUID.class,booking));
        assertEquals(admin,db.queryForObject("SELECT verified_by FROM booking WHERE id=? AND verified_at IS NOT NULL",UUID.class,booking));
        post(path + "/decision",admin,Map.of("decision","APPROVE")).andExpect(status().isConflict());
        post(path + "/cancel",customer,Map.of()).andExpect(status().isConflict());
        send("PUT",path,customer,Map.of("booking",input(sedan,"2035-01-01T10:00"))).andExpect(status().isConflict());
        assertEquals(1, db.queryForObject("SELECT count(*) FROM trip WHERE booking_id=?",Integer.class,booking));
        assertEquals(1, db.queryForObject("""
                SELECT count(*) FROM notification WHERE account_id=? AND type='BOOKING_APPROVED' AND target_route=?
                """,Integer.class,customer,path.substring("/api".length())));
        assertEquals(1, db.queryForObject("""
                SELECT count(*) FROM notification WHERE account_id=(SELECT driver_id FROM vehicle WHERE id=?)
                AND type='DRIVER_ASSIGNED' AND target_route=(SELECT '/trips/' || id FROM trip WHERE booking_id=?)
                """,Integer.class,originalVehicle,booking));
    }

    @Test
    void enforcesQuoteAndPurchaseOrderPrerequisitesAndBlocksDocumentInvalidation() throws Exception {
        vehicle(sedan,4,5,"ACTIVE","ACTIVE","2099-01-01","2099-01-01");
        db.update("UPDATE customer SET customer_type='CORPORATE', company_name='Fixture', company_address='Address', contact_person='Person' WHERE account_id=?",customer);
        var body = input(sedan,"2035-01-01T10:00");
        body.put("quotationRequired",true);
        body.put("purchaseOrderRequired",true);
        UUID booking = created(post("/api/bookings",customer,body));
        String path = "/api/bookings/" + booking;
        post(path+"/decision",admin,Map.of("decision","APPROVE")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("An approved quotation matching the booked fare is required"));
        db.update("""
                INSERT INTO quotation(booking_id,number,status,amount,valid_until,issued_by,issued_at,responded_at,snapshot)
                VALUES (?,?,'APPROVED',99,'2035-01-01T08:00Z',?,'2034-12-31T23:00Z','2034-12-31T23:30Z','{}')
                """,booking,UUID.randomUUID().toString(),admin);
        post(path+"/decision",admin,Map.of("decision","APPROVE")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("An approved quotation matching the booked fare is required"));
        db.update("UPDATE quotation SET amount=0.12 WHERE booking_id=?",booking);
        send("PUT",path,customer,Map.of("booking",body)).andExpect(status().isConflict());
        post(path+"/decision",admin,Map.of("decision","APPROVE")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("A recorded purchase order is required for this corporate booking"));
        db.update("""
                INSERT INTO purchase_order(booking_id,reference,po_date,amount,document_url,recorded_by)
                VALUES (?,?,'2035-01-01',0.12,'fixture',?)
                """,booking,UUID.randomUUID().toString(),admin);
        post(path+"/decision",admin,Map.of("decision","APPROVE")).andExpect(status().isOk());
    }

    @Test
    void rejectsWithReasonAndReleasesHoldOrConfirmsExplicitReplacement() throws Exception {
        UUID old = vehicle(sedan,4,5,"ACTIVE","ACTIVE","2099-01-01","2099-01-01");
        UUID booking = create(customer,sedan,"2035-01-01T10:00");
        post("/api/bookings/"+booking+"/decision",admin,Map.of("decision","REJECT","reason"," ")).andExpect(status().isBadRequest());
        post("/api/bookings/"+booking+"/decision",admin,Map.of("decision","REJECT","reason","Unable to serve"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.rejectionReason").value("Unable to serve"));
        assertEquals(old,liveVehicle(booking,"RELEASED"));
        UUID pending = create(customer,sedan,"2035-01-01T10:00");
        db.update("UPDATE account SET status='INACTIVE' WHERE id=(SELECT driver_id FROM vehicle WHERE id=?)",old);
        UUID replacement = vehicle(sedan,4,5,"ACTIVE","ACTIVE","2099-01-01","2099-01-01");
        post("/api/bookings/"+pending+"/decision",admin,Map.of("decision","APPROVE")).andExpect(status().isConflict());
        post("/api/bookings/"+pending+"/decision",admin,Map.of("decision","APPROVE","replacementVehicleId",replacement))
                .andExpect(status().isOk());
        assertEquals(old,liveVehicle(pending,"RELEASED"));
        assertEquals(replacement,liveVehicle(pending,"CONFIRMED"));
    }

    @Test
    void serializesApprovalAndCancellationAndRollsBackDecisionWhenNotificationFails() throws Exception {
        vehicle(sedan,4,5,"ACTIVE","ACTIVE","2099-01-01","2099-01-01");
        UUID booking = create(customer,sedan,"2035-01-01T10:00");
        String path = "/api/bookings/"+booking;
        db.execute("ALTER TABLE notification ADD CONSTRAINT phase5_failure_probe CHECK (type <> 'BOOKING_APPROVED') NOT VALID");
        try {
            post(path+"/decision",admin,Map.of("decision","APPROVE")).andExpect(status().isInternalServerError());
            assertNotNull(assignment(booking,"HELD"));
            assertEquals("PENDING", db.queryForObject("SELECT status FROM booking WHERE id=?",String.class,booking));
            assertEquals(0, db.queryForObject("SELECT count(*) FROM trip WHERE booking_id=?",Integer.class,booking));
        } finally {
            db.execute("ALTER TABLE notification DROP CONSTRAINT phase5_failure_probe");
        }
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var approved = executor.submit(() -> post(path+"/decision",admin,Map.of("decision","APPROVE")).andReturn().getResponse().getStatus());
            var cancelled = executor.submit(() -> post(path+"/cancel",customer,Map.of()).andReturn().getResponse().getStatus());
            assertEquals(List.of(200,409),java.util.stream.Stream.of(approved.get(),cancelled.get()).sorted().toList());
        }
        String status = db.queryForObject("SELECT status FROM booking WHERE id=?",String.class,booking);
        assertEquals(status.equals("ASSIGNED") ? 1 : 0, db.queryForObject("SELECT count(*) FROM trip WHERE booking_id=?",Integer.class,booking));
    }

    UUID assignment(UUID booking, String status) {
        return db.queryForObject("SELECT id FROM assignment WHERE booking_id=? AND status=?",UUID.class,booking,status);
    }

    @Test
    void tripViewsScopeOwnershipAndExcludePrivateFields() throws Exception {
        UUID vehicle = availableSedan();
        UUID booking = approved("2035-01-01T10:00");
        UUID trip = tripId(booking);
        UUID driver = driverId(vehicle);
        String path = "/api/trips/" + trip;
        mvc.perform(get(path).header("Authorization",token(admin))).andExpect(status().isOk())
                .andExpect(jsonPath("$.assignmentHistory.length()").value(1));
        mvc.perform(get(path).header("Authorization",token(customer))).andExpect(status().isOk())
                .andExpect(jsonPath("$.customer").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.proofKey").doesNotExist());
        mvc.perform(get(path).header("Authorization",token(customer("VERIFIED","ACTIVE")))).andExpect(status().isNotFound());
        mvc.perform(get(path).header("Authorization",token(account("DRIVER","ACTIVE")))).andExpect(status().isNotFound());
        mvc.perform(get("/api/trips").param("scope","TODAY").header("Authorization",token(driver)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(trip.toString()));
        mvc.perform(get("/api/trips").param("from","2035-01-01").param("to","2035-01-01")
                        .param("status","ASSIGNED").param("size","1").header("Authorization",token(admin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1));
    }

    private UUID tripId(UUID booking) {
        return db.queryForObject("SELECT id FROM trip WHERE booking_id=?",UUID.class,booking);
    }

    @Test
    void recordsOrderedDriverMilestonesAndBlocksUnfinishedOverruns() throws Exception {
        UUID vehicle = availableSedan();
        UUID booking = approved("2035-01-01T10:00");
        UUID trip = tripId(booking);
        UUID driver = driverId(vehicle);
        UUID laterTrip = tripId(approved("2035-01-01T11:30"));
        milestone(trip,admin,"ON_THE_WAY").andExpect(status().isForbidden());
        milestone(trip,customer,"ON_THE_WAY").andExpect(status().isForbidden());
        milestone(trip,account("DRIVER","ACTIVE"),"ON_THE_WAY").andExpect(status().isForbidden());
        milestone(trip,driver,"PICKED_UP").andExpect(status().isConflict());
        send("PATCH","/api/trips/"+trip+"/status",driver,Map.of("status","ON_THE_WAY","at","2035-01-01T00:01:00Z"))
                .andExpect(status().isBadRequest());
        TIME.set(NOW.plusSeconds(5));
        milestone(trip,driver,"ON_THE_WAY").andExpect(status().isOk());
        assertEquals(java.sql.Timestamp.from(TIME.get()),db.queryForObject("SELECT on_the_way_at FROM trip WHERE id=?",java.sql.Timestamp.class,trip));
        assertEquals("IN_PROGRESS",db.queryForObject("SELECT status FROM booking WHERE id=?",String.class,booking));
        milestone(trip,driver,"ON_THE_WAY").andExpect(status().isConflict());
        TIME.set(NOW);
        milestone(trip,driver,"ARRIVED_PICKUP").andExpect(status().isConflict());
        TIME.set(NOW.plusSeconds(10));
        milestone(trip,driver,"ARRIVED_PICKUP").andExpect(status().isOk());
        milestone(trip,driver,"PICKED_UP").andExpect(status().isOk());
        milestone(trip,driver,"ARRIVED_DESTINATION").andExpect(status().isOk());
        milestone(trip,driver,"COMPLETED").andExpect(status().isConflict());
        TIME.set(Instant.parse("2035-01-01T03:01:00Z"));
        post("/api/bookings",customer,input(sedan,"2035-01-01T12:30")).andExpect(status().isConflict());
        milestone(laterTrip,driver,"ON_THE_WAY").andExpect(status().isConflict());
        assertEquals(4,db.queryForObject("SELECT count(*) FROM notification WHERE account_id=? AND target_route=? AND type LIKE 'TRIP_%'",
                Integer.class,customer,"/trips/"+trip));
    }

    @Test
    void rollsBackMilestoneWithNotificationAndSerializesDuplicateUpdates() throws Exception {
        UUID vehicle=availableSedan();
        UUID booking=approved("2035-01-01T10:00");
        UUID trip=tripId(booking);
        UUID driver=driverId(vehicle);
        db.execute("ALTER TABLE notification ADD CONSTRAINT phase6_failure_probe CHECK (type <> 'TRIP_ON_THE_WAY') NOT VALID");
        try {
            milestone(trip,driver,"ON_THE_WAY").andExpect(status().isInternalServerError());
            assertEquals("ASSIGNED",db.queryForObject("SELECT status FROM booking WHERE id=?",String.class,booking));
            assertEquals("ASSIGNED",db.queryForObject("SELECT status FROM trip WHERE id=?",String.class,trip));
        } finally { db.execute("ALTER TABLE notification DROP CONSTRAINT phase6_failure_probe"); }
        try (var executor=Executors.newVirtualThreadPerTaskExecutor()) {
            var a=executor.submit(() -> milestone(trip,driver,"ON_THE_WAY").andReturn().getResponse().getStatus());
            var b=executor.submit(() -> milestone(trip,driver,"ON_THE_WAY").andReturn().getResponse().getStatus());
            assertEquals(List.of(200,409),java.util.stream.Stream.of(a.get(),b.get()).sorted().toList());
        }
    }

    private ResultActions milestone(UUID trip, UUID actor, String status) throws Exception {
        return send("PATCH","/api/trips/"+trip+"/status",actor,Map.of("status",status));
    }

    @Test
    void validatesPrivateProofReplacementAndCompletionIncludingMissingOrCorruptFiles() throws Exception {
        UUID vehicle=availableSedan();
        UUID booking=approved("2035-01-01T10:00");
        UUID trip=tripId(booking);
        UUID driver=driverId(vehicle);
        var image=Phase3IntegrationTest.image("image");
        uploadProof(trip,driver,image).andExpect(status().isConflict());
        arriveDestination(trip,driver);
        uploadProof(trip,admin,image).andExpect(status().isForbidden());
        uploadProof(trip,account("DRIVER","ACTIVE"),image).andExpect(status().isForbidden());
        uploadProof(trip,driver,image).andExpect(status().isOk()).andExpect(jsonPath("$.proofAvailable").value(true))
                .andExpect(jsonPath("$.proofKey").doesNotExist());
        var initial=proofPath(trip);
        mvc.perform(get("/api/trips/"+trip).header("Authorization",token(admin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.proofUploadedAt").isNotEmpty())
                .andExpect(jsonPath("$.assignmentConfirmedAt").isNotEmpty())
                .andExpect(jsonPath("$.assignmentHistory[0].reservedFrom").isNotEmpty())
                .andExpect(jsonPath("$.assignmentHistory[0].reservedUntil").isNotEmpty())
                .andExpect(jsonPath("$.assignmentHistory[0].confirmedAt").isNotEmpty());
        mvc.perform(get("/api/trips/"+trip).header("Authorization",token(customer)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.proofUploadedAt").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.assignmentConfirmedAt").value(org.hamcrest.Matchers.nullValue()));
        assertTrue(java.nio.file.Files.exists(initial));
        var fake=new org.springframework.mock.web.MockMultipartFile("image","fake.png","image/png",new byte[]{1,2});
        uploadProof(trip,driver,fake).andExpect(status().isBadRequest());
        var big=new org.springframework.mock.web.MockMultipartFile("image","large.png","image/png",new byte[maxImageBytes+1]);
        uploadProof(trip,driver,big).andExpect(status().isPayloadTooLarge());
        assertEquals(initial,proofPath(trip));
        for (UUID viewer : List.of(admin,driver)) {
            mvc.perform(get("/api/trips/"+trip+"/proof").header("Authorization",token(viewer)))
                    .andExpect(status().isOk()).andExpect(content().contentType("image/png"));
        }
        mvc.perform(get("/api/trips/"+trip+"/proof").header("Authorization",token(customer))).andExpect(status().isForbidden());
        mvc.perform(get("/api/trips/"+trip+"/proof").header("Authorization",token(account("DRIVER","ACTIVE"))))
                .andExpect(status().isNotFound());
        uploadProof(trip,driver,image).andExpect(status().isOk());
        assertFalse(java.nio.file.Files.exists(initial));
        var corrupted=proofPath(trip);
        java.nio.file.Files.write(corrupted,new byte[]{1,2,3});
        milestone(trip,driver,"COMPLETED").andExpect(status().isConflict());
        java.nio.file.Files.delete(corrupted);
        milestone(trip,driver,"COMPLETED").andExpect(status().isConflict());
        uploadProof(trip,driver,image).andExpect(status().isOk());
        milestone(trip,driver,"COMPLETED").andExpect(status().isOk());
        assertEquals("COMPLETED",db.queryForObject("SELECT status FROM booking WHERE id=?",String.class,booking));
        assertEquals(vehicle,liveVehicle(booking,"COMPLETED"));
        assertTrue(java.nio.file.Files.exists(proofPath(trip)));
        uploadProof(trip,driver,image).andExpect(status().isConflict());
        milestone(trip,driver,"ARRIVED_DESTINATION").andExpect(status().isConflict());
        mvc.perform(get("/api/trips").param("scope","COMPLETED").header("Authorization",token(driver)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(trip.toString()));
        post("/api/bookings",customer,input(sedan,"2035-01-01T10:30")).andExpect(status().isConflict());
        create(customer,sedan,"2035-01-01T11:00");
    }

    @Test
    void compensatesFailedProofWritesAndSerializesProofWithDuplicateCompletion() throws Exception {
        UUID vehicle=availableSedan();
        UUID trip=tripId(approved("2035-01-01T10:00"));
        UUID driver=driverId(vehicle);
        arriveDestination(trip,driver);
        var image=Phase3IntegrationTest.image("image");
        uploadProof(trip,driver,image).andExpect(status().isOk());
        var old=proofPath(trip);
        long filesBefore;
        try(var entries=java.nio.file.Files.list(java.nio.file.Path.of(proofRoot))){ filesBefore=entries.count(); }
        db.execute("ALTER TABLE trip ADD CONSTRAINT phase6_proof_probe CHECK (id <> '"+trip+
                "' OR proof_image_url='"+old.getFileName()+"') NOT VALID");
        try{
            uploadProof(trip,driver,image).andExpect(status().isInternalServerError());
            assertEquals(old,proofPath(trip));
            assertTrue(java.nio.file.Files.exists(old));
            try(var entries=java.nio.file.Files.list(java.nio.file.Path.of(proofRoot))){ assertEquals(filesBefore,entries.count()); }
        }finally{db.execute("ALTER TABLE trip DROP CONSTRAINT phase6_proof_probe");}
        try(var executor=Executors.newVirtualThreadPerTaskExecutor()){
            var upload=executor.submit(() -> uploadProof(trip,driver,image).andReturn().getResponse().getStatus());
            var a=executor.submit(() -> milestone(trip,driver,"COMPLETED").andReturn().getResponse().getStatus());
            var b=executor.submit(() -> milestone(trip,driver,"COMPLETED").andReturn().getResponse().getStatus());
            assertEquals(List.of(200,409),java.util.stream.Stream.of(a.get(),b.get()).sorted().toList());
            assertTrue(Set.of(200,409).contains(upload.get()));
        }
        assertEquals(1,db.queryForObject("SELECT count(*) FROM notification WHERE target_route=? AND type='TRIP_COMPLETED'",
                Integer.class,"/trips/"+trip));
        assertTrue(java.nio.file.Files.exists(proofPath(trip)));
    }

    private java.nio.file.Path proofPath(UUID trip) {
        return java.nio.file.Path.of(proofRoot,db.queryForObject("SELECT proof_image_url FROM trip WHERE id=?",String.class,trip));
    }

    private ResultActions uploadProof(UUID trip, UUID actor, org.springframework.mock.web.MockMultipartFile image) throws Exception {
        return mvc.perform(multipart(org.springframework.http.HttpMethod.PUT,"/api/trips/"+trip+"/proof")
                .file(image).header("Authorization",token(actor)));
    }

    private void arriveDestination(UUID trip, UUID driver) throws Exception {
        for(String status : List.of("ON_THE_WAY","ARRIVED_PICKUP","PICKED_UP","ARRIVED_DESTINATION")){
            milestone(trip,driver,status).andExpect(status().isOk());
        }
    }

    @Test
    void calculatesFypChargesFromTheHistoricalFareAfterPricingChanges() throws Exception {
        UUID vehicle = availableSedan();
        mvc.perform(put("/api/vehicle-categories/" + sedan + "/pricing")
                .header("Authorization", token(customer)).contentType("application/json")
                .content("{\"ratePerKm\":2.00}")).andExpect(status().isForbidden());
        mvc.perform(put("/api/vehicle-categories/" + sedan + "/pricing")
                .header("Authorization", token(admin)).contentType("application/json")
                .content("{\"ratePerKm\":2.00}")).andExpect(status().isOk());
        var input = input(sedan, "2035-01-01T10:00");
        input.put("pickup", Map.of("address", "Fixture origin", "latitude", 6, "longitude", 101));
        long bookingsBefore = count("booking");
        long assignmentsBefore = count("assignment");
        input.put("acceptedFare", new BigDecimal("99.99"));
        post("/api/bookings", customer, input).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Estimated fare changed. Refresh the estimate before confirming."));
        assertEquals(bookingsBefore, count("booking"));
        assertEquals(assignmentsBefore, count("assignment"));
        input.put("acceptedFare", new BigDecimal("100.00"));
        var created = post("/api/bookings", customer, input).andExpect(status().isCreated()).andReturn();
        UUID booking = UUID.fromString(json.readTree(created.getResponse().getContentAsString()).get("id").asText());
        post("/api/bookings/" + booking + "/decision", admin, Map.of("decision", "APPROVE"))
                .andExpect(status().isOk());
        UUID trip = tripId(booking);
        UUID driver = driverId(vehicle);
        arriveDestination(trip, driver);
        uploadProof(trip, driver, Phase3IntegrationTest.image("image")).andExpect(status().isOk());
        milestone(trip, driver, "COMPLETED").andExpect(status().isOk());
        mvc.perform(put("/api/vehicle-categories/" + sedan + "/pricing")
                .header("Authorization", token(admin)).contentType("application/json")
                .content("{\"ratePerKm\":9.99}")).andExpect(status().isOk());
        assertEquals("50.00|2.00|100.00", db.queryForObject("""
                SELECT distance_km || '|' || rate_snapshot || '|' || estimated_fare
                FROM booking WHERE id=?
                """, String.class, booking));

        String path = "/api/trips/" + trip + "/charges/preview";
        for (int minutes : List.of(0, 1, 30, 45, 60, 90)) {
            post(path, admin, Map.of("tollFee", 0, "parkingFee", 0, "extraMinutes", minutes))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.extraCharge").value(minutes))
                    .andExpect(jsonPath("$.finalFare").value(100 + minutes));
        }
        post(path, admin, Map.of("tollFee", 8.50, "parkingFee", 5, "extraMinutes", 45))
                .andExpect(status().isOk()).andExpect(jsonPath("$.finalFare").value(158.50));
        post(path, admin, Map.of("tollFee", -1, "parkingFee", 0, "extraMinutes", 0))
                .andExpect(status().isBadRequest());
    }

    @Test
    void confirmsRoundedSnapshotChargesOnceAndProtectsExistingInvoice() throws Exception {
        UUID vehicle=availableSedan();
        UUID trip=tripId(approved("2035-01-01T10:00"));
        UUID driver=driverId(vehicle);
        String path="/api/trips/"+trip+"/charges";
        var zero=Map.of("tollFee",0,"parkingFee",0,"extraMinutes",0);
        var charges=Map.of("tollFee",new BigDecimal("0.125"),"parkingFee",new BigDecimal("0.235"),"extraMinutes",3);
        post(path+"/confirm",admin,zero).andExpect(status().isConflict());
        post(path+"/confirm",customer,zero).andExpect(status().isForbidden());
        post(path+"/preview",driver,zero).andExpect(status().isForbidden());
        arriveDestination(trip,driver);
        uploadProof(trip,driver,Phase3IntegrationTest.image("image")).andExpect(status().isOk());
        milestone(trip,driver,"COMPLETED").andExpect(status().isOk());
        db.update("UPDATE vehicle_category SET rate_per_km=9.99 WHERE id=?",sedan);
        post(path+"/preview",admin,zero).andExpect(status().isOk()).andExpect(jsonPath("$.finalFare").value(0.12));
        post(path+"/preview",admin,charges).andExpect(status().isOk())
                .andExpect(jsonPath("$.tollFee").value(0.13)).andExpect(jsonPath("$.parkingFee").value(0.24))
                .andExpect(jsonPath("$.extraCharge").value(3)).andExpect(jsonPath("$.finalFare").value(3.49));
        for (var invalid : List.of(Map.of("tollFee",-1,"parkingFee",0,"extraMinutes",0),
                Map.of("tollFee",0,"parkingFee",-1,"extraMinutes",0),Map.of("tollFee",0,"parkingFee",0,"extraMinutes",-1),
                Map.of("tollFee","NaN","parkingFee",0,"extraMinutes",0),Map.of("tollFee",0,"parkingFee",0,"extraMinutes",0,"finalFare",1))){
            post(path+"/confirm",admin,invalid).andExpect(status().isBadRequest());
        }
        try(var executor=Executors.newVirtualThreadPerTaskExecutor()){
            var a=executor.submit(() -> post(path+"/confirm",admin,charges).andReturn().getResponse().getStatus());
            var b=executor.submit(() -> post(path+"/confirm",admin,charges).andReturn().getResponse().getStatus());
            assertEquals(List.of(200,409),java.util.stream.Stream.of(a.get(),b.get()).sorted().toList());
        }
        assertEquals("0.12|0.13|0.24|3|60.00|3.49",db.queryForObject("""
                SELECT base_fare||'|'||toll_fee||'|'||parking_fee||'|'||extra_minutes||'|'||extra_hour_rate||'|'||final_fare
                FROM trip WHERE id=?
                """,String.class,trip));
        assertEquals(admin,db.queryForObject("SELECT charges_confirmed_by FROM trip WHERE id=? AND charges_confirmed_at IS NOT NULL",UUID.class,trip));
        assertEquals(1,db.queryForObject("SELECT count(*) FROM notification WHERE target_route=? AND type='TRIP_CHARGES_CONFIRMED'",
                Integer.class,"/trips/"+trip));
        mvc.perform(get("/api/trips/"+trip).header("Authorization",token(customer))).andExpect(status().isOk())
                .andExpect(jsonPath("$.finalFare").value(3.49)).andExpect(jsonPath("$.charges").value(org.hamcrest.Matchers.nullValue()));
        db.update("INSERT INTO invoice(trip_id,number,amount,issued_by,snapshot) VALUES (?,?,3.49,?,'{}')",
                trip,UUID.randomUUID().toString(),admin);
        post(path+"/confirm",admin,zero).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("An existing invoice protects these trip charges"));
        assertEquals("3.49",db.queryForObject("SELECT CAST(final_fare AS text) FROM trip WHERE id=?",String.class,trip));
    }

    @Test
    void serializesReassignmentWithStatusAndPickupAndRevokesOldDriverAccess() throws Exception {
        for (boolean pickup : List.of(false,true)) {
            availableSedan();
            UUID booking=approved(pickup ? "2035-01-01T11:30" : "2035-01-01T10:30");
            UUID trip=tripId(booking);
            UUID oldDriver=driverId(liveVehicle(booking,"CONFIRMED"));
            UUID old=assignment(booking,"CONFIRMED");
            UUID replacement=availableSedan();
            String path="/api/bookings/"+booking+"/reassign";
            if(pickup){
                milestone(trip,oldDriver,"ON_THE_WAY").andExpect(status().isOk());
                milestone(trip,oldDriver,"ARRIVED_PICKUP").andExpect(status().isOk());
            }
            try(var executor=Executors.newVirtualThreadPerTaskExecutor()){
                var change=executor.submit(() -> post(path,admin,Map.of("expectedAssignmentId",old,"replacementVehicleId",replacement))
                        .andReturn().getResponse().getStatus());
                var advance=executor.submit(() -> milestone(trip,oldDriver,pickup ? "PICKED_UP" : "ON_THE_WAY")
                        .andReturn().getResponse().getStatus());
                int reassigned=change.get(), advanced=advance.get();
                if(pickup) assertTrue(reassigned==409 && advanced==200 || reassigned==200 && advanced==403);
                else assertTrue(reassigned==200 && (advanced==200 || advanced==403));
                if(reassigned==200){
                    mvc.perform(get("/api/trips/"+trip).header("Authorization",token(oldDriver))).andExpect(status().isNotFound());
                    milestone(trip,oldDriver,"ARRIVED_DESTINATION").andExpect(status().isForbidden());
                    assertEquals(replacement,liveVehicle(booking,"CONFIRMED"));
                } else assertEquals(old,assignment(booking,"CONFIRMED"));
            }
        }
    }

    private UUID driverId(UUID vehicle) {
        return db.queryForObject("SELECT driver_id FROM vehicle WHERE id=?",UUID.class,vehicle);
    }

    @Test
    void reassignsAtExactly120MinutesAndPreservesHistoryAndFare() throws Exception {
        var original = availableSedan();
        UUID booking = approved("2035-01-01T10:00");
        UUID old = assignment(booking,"CONFIRMED");
        var replacement = availableSedan();
        var path = "/api/bookings/" + booking;
        mvc.perform(get(path+"/replacement-resources").header("Authorization",token(admin))).andExpect(status().isOk())
                .andExpect(jsonPath("$.currentAssignmentId").value(old.toString()))
                .andExpect(jsonPath("$.resources[0].vehicleId").value(replacement.toString()));
        post(path+"/reassign",admin,Map.of("expectedAssignmentId",old,"replacementVehicleId",replacement))
                .andExpect(status().isOk()).andExpect(jsonPath("$.previousAssignmentId").value(old.toString()))
                .andExpect(jsonPath("$.booking.estimatedFare").value(0.12));
        UUID updated = assignment(booking,"CONFIRMED");
        assertNotEquals(old, updated);
        assertEquals(updated, db.queryForObject("SELECT assignment_id FROM trip WHERE booking_id=?",UUID.class,booking));
        assertEquals(old, assignment(booking,"REASSIGNED"));
        assertEquals(original,liveVehicle(booking,"REASSIGNED"));
        assertEquals(replacement,liveVehicle(booking,"CONFIRMED"));
        assertEquals("0.12",db.queryForObject("SELECT CAST(estimated_fare AS text) FROM booking WHERE id=?",String.class,booking));
        assertTrue(db.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM notification n JOIN trip t ON n.target_route='/trips/' || t.id
                  WHERE t.booking_id=? AND n.type='DRIVER_REMOVED' AND n.account_id=(SELECT driver_id FROM vehicle WHERE id=?))
                """,Boolean.class,booking,original));
        assertEquals(1,db.queryForObject("SELECT count(*) FROM notification WHERE account_id=? AND type='TRIP_REASSIGNED' AND target_route=?",
                Integer.class,customer,"/bookings/"+booking));
        assertTrue(db.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM notification n JOIN trip t ON n.target_route='/trips/' || t.id
                  WHERE t.booking_id=? AND n.type='DRIVER_ASSIGNED' AND n.account_id=(SELECT driver_id FROM vehicle WHERE id=?))
                """,Boolean.class,booking,replacement));
    }

    @Test
    void requiresEmergencyReasonAndRejectsScheduledOrActualPickup() throws Exception {
        var initial = availableSedan();
        UUID booking = approved("2035-01-01T09:30");
        UUID old = assignment(booking,"CONFIRMED");
        UUID replacement = availableSedan();
        String path = "/api/bookings/" + booking + "/reassign";
        Map<String,Object> request = new HashMap<>(Map.of("expectedAssignmentId",old,"replacementVehicleId",replacement));
        post(path,admin,request).andExpect(status().isConflict());
        request.put("emergency",true);
        post(path,admin,request).andExpect(status().isConflict());
        request.put("reason","New driver required");
        db.update("UPDATE trip SET picked_up_at='2035-01-01T00:01Z', status='PICKED_UP' WHERE booking_id=?",booking);
        TIME.set(NOW.plusSeconds(120));
        post(path,admin,request).andExpect(status().isConflict());
        assertEquals(initial, liveVehicle(booking,"CONFIRMED"));
        db.update("UPDATE trip SET picked_up_at=NULL, status='ASSIGNED' WHERE booking_id=?",booking);
        var pickup = Instant.parse("2035-01-01T01:30:00Z");
        TIME.set(pickup);
        post(path,admin,request).andExpect(status().isConflict());
        TIME.set(pickup.plusSeconds(1));
        post(path,admin,request).andExpect(status().isConflict());
        TIME.set(NOW);
        post(path,admin,request).andExpect(status().isOk());
        assertEquals("true|New driver required",db.queryForObject("""
                SELECT emergency_flag::text || '|' || reassignment_reason FROM assignment
                WHERE booking_id=? AND status='CONFIRMED'
                """,String.class,booking));
    }

    @Test
    void refusesUnavailableReplacementAndPreventsAConcurrentOverwrite() throws Exception {
        UUID initial = availableSedan();
        UUID booking = approved("2035-01-01T11:00");
        UUID current = assignment(booking,"CONFIRMED");
        UUID occupied = availableSedan();
        create(customer("VERIFIED","ACTIVE"),sedan,"2035-01-01T11:00");
        String path = "/api/bookings/" + booking + "/reassign";
        post(path,admin,Map.of("expectedAssignmentId",current,"replacementVehicleId",occupied))
                .andExpect(status().isConflict());
        assertEquals(initial,liveVehicle(booking,"CONFIRMED"));
        UUID one = availableSedan();
        UUID two = availableSedan();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var first = executor.submit(() -> post(path,admin,Map.of("expectedAssignmentId",current,
                    "replacementVehicleId",one)).andReturn().getResponse().getStatus());
            var second = executor.submit(() -> post(path,admin,Map.of("expectedAssignmentId",current,
                    "replacementVehicleId",two)).andReturn().getResponse().getStatus());
            assertEquals(List.of(200,409),java.util.stream.Stream.of(first.get(),second.get()).sorted().toList());
        }
        assertTrue(Set.of(one,two).contains(liveVehicle(booking,"CONFIRMED")));
        assertEquals(1,db.queryForObject("SELECT count(*) FROM assignment WHERE booking_id=? AND status='REASSIGNED'",
                Integer.class,booking));
    }

    @Test
    void smokeTestsBookingAndAssignmentOverRealHttpWithTestRouting() throws Exception {
        availableSedan();
        var body = input(sedan,"2035-01-01T11:00");
        body.put("pickup",Map.of("address","Airport Fixture","latitude",4,"longitude",101));
        body.put("flight",Map.of("number","TEST01","at","2035-01-01T10:00"));
        var estimate = http("POST","/api/bookings/estimate",customer,body,200);
        assertEquals(sedan.toString(),estimate.get("recommendedCategoryId").asText());
        var created = http("POST","/api/bookings",customer,body,201);
        UUID booking = UUID.fromString(created.get("id").asText());
        String path = "/api/bookings/" + booking;
        assertEquals("TEST01",http("GET",path,customer,null,200).get("flight").get("number").asText());
        assertTrue(created.get("assignedResource").isNull());
        body.put("specialRequest","HTTP update");
        http("PUT",path,customer,Map.of("booking",body),200);
        http("POST",path+"/decision",admin,Map.of("decision","APPROVE"),200);
        var replacement = availableSedan();
        var options = http("GET",path+"/replacement-resources",admin,null,200);
        var response = http("POST",path+"/reassign",admin,Map.of("expectedAssignmentId",
                options.get("currentAssignmentId").asText(),"replacementVehicleId",replacement),200);
        assertNotNull(response.get("previousAssignmentId"));
        assertEquals(replacement,liveVehicle(booking,"CONFIRMED"));
        assertEquals("HTTP update",db.queryForObject("SELECT special_request FROM booking WHERE id=?",String.class,booking));
    }

    private com.fasterxml.jackson.databind.JsonNode http(String method, String path, UUID actor,
            Map<String,?> body, int expected) throws Exception {
        var builder = java.net.http.HttpRequest.newBuilder(java.net.URI.create("http://127.0.0.1:"+port+path))
                .header("Authorization",token(actor)).timeout(Duration.ofSeconds(10));
        var payload = body == null ? java.net.http.HttpRequest.BodyPublishers.noBody()
                : java.net.http.HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(body));
        if (body != null) builder.header("Content-Type","application/json");
        try (var client = java.net.http.HttpClient.newHttpClient()) {
            var response = client.send(builder.method(method,payload).build(),
                    java.net.http.HttpResponse.BodyHandlers.ofString());
            assertEquals(expected,response.statusCode(),response::body);
            return json.readTree(response.body());
        }
    }

    @Test
    void customerRegistrationThroughDriverCompletionAndCustomerDocuments() throws Exception {
        UUID vehicle = availableSedan();
        UUID driver = driverId(vehicle);
        String email = UUID.randomUUID() + "@example.test";
        UUID rider = created(mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .post("/api/accounts/register").contentType("application/json")
                .content(json.writeValueAsBytes(Map.of(
                        "identity", Map.of("email", email, "password", UUID.randomUUID().toString(), "fullName", "Synthetic Rider"),
                        "customer", Map.of("type", "INDIVIDUAL"))))));
        http("POST", "/api/accounts/" + rider + "/verification", admin, Map.of("decision", "VERIFIED"), 200);
        UUID booking = create(rider, sedan, "2035-01-01T10:00");
        http("POST", "/api/bookings/" + booking + "/decision", admin, Map.of("decision", "APPROVE"), 200);
        UUID trip = tripId(booking);
        String path = "/api/trips/" + trip;
        assertEquals(trip.toString(), http("GET", "/api/trips?scope=ACTIVE", driver, null, 200)
                .get("items").get(0).get("id").asText());
        for (String next : List.of("ON_THE_WAY", "ARRIVED_PICKUP", "PICKED_UP", "ARRIVED_DESTINATION")) {
            milestone(trip, driver, next).andExpect(status().isOk());
            assertEquals(next, http("GET", path, rider, null, 200).get("status").asText());
            assertEquals(next, http("GET", path, admin, null, 200).get("status").asText());
        }
        milestone(trip, driver, "COMPLETED").andExpect(status().isConflict());
        uploadProof(trip, driver, Phase3IntegrationTest.image("image")).andExpect(status().isOk());
        milestone(trip, driver, "COMPLETED").andExpect(status().isOk());
        assertEquals("COMPLETED", http("GET", "/api/bookings/" + booking, rider, null, 200).get("status").asText());
        assertNotNull(http("GET", path, admin, null, 200).get("milestones").get("completedAt").textValue());
        confirmChargesForDocuments(trip);
        UUID invoice = created(post("/api/invoices?tripId=" + trip, admin, Map.of()));
        UUID receipt = created(post("/api/receipts?invoiceId=" + invoice, admin,
                Map.of("amountReceived", "3.49", "paymentMethod", "Transfer",
                        "paymentDate", NOW.toString(), "paymentReference", "SYN-PHASE-10C")));
        for (String document : List.of("INVOICE/" + invoice, "RECEIPT/" + receipt)) {
            String documentPath = "/api/business-documents/" + document;
            http("GET", documentPath, rider, null, 200);
            mvc.perform(get(documentPath + "/pdf").header("Authorization", token(rider)))
                    .andExpect(status().isOk()).andExpect(content().contentType("application/pdf"));
        }
    }

    private UUID approved(String pickup) throws Exception {
        UUID booking = create(customer,sedan,pickup);
        post("/api/bookings/"+booking+"/decision",admin,Map.of("decision","APPROVE")).andExpect(status().isOk());
        return booking;
    }

    private UUID availableSedan() {
        return vehicle(sedan,4,5,"ACTIVE","ACTIVE","2099-01-01","2099-01-01");
    }

    @Test
    void rollsBackHoldReplacementWhenNotificationCannotBeSaved() throws Exception {
        availableSedan();
        UUID booking = create(customer,sedan,"2035-01-01T10:00");
        UUID original = assignment(booking,"HELD");
        db.execute("ALTER TABLE notification ADD CONSTRAINT phase5_fail_update CHECK (type <> 'BOOKING_UPDATED') NOT VALID");
        try {
            send("PUT","/api/bookings/"+booking,customer,Map.of("booking",input(sedan,"2035-01-01T11:00")))
                    .andExpect(status().isInternalServerError());
            assertEquals(original,assignment(booking,"HELD"));
            assertEquals(1,db.queryForObject("SELECT count(*) FROM assignment WHERE booking_id=?",Integer.class,booking));
            assertEquals("2035-01-01 10:00",db.queryForObject("""
                    SELECT to_char(pickup_at AT TIME ZONE 'Asia/Kuala_Lumpur','YYYY-MM-DD HH24:MI')
                    FROM booking WHERE id=?
                    """,String.class,booking));
        } finally {
            db.execute("ALTER TABLE notification DROP CONSTRAINT phase5_fail_update");
        }
    }

    @Test
    void vehicleDeactivationAndBookingCreationRespectTheSameLock() throws Exception {
        UUID vehicle = availableSedan();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var booked = executor.submit(() -> post("/api/bookings",customer,input(sedan,"2035-01-01T10:00"))
                    .andReturn().getResponse().getStatus());
            var deactivated = executor.submit(() -> send("PATCH","/api/vehicles/"+vehicle,admin,Map.of("status","INACTIVE"))
                    .andReturn().getResponse().getStatus());
            var statuses = List.of(booked.get(),deactivated.get());
            assertTrue(statuses.equals(List.of(201,409)) || statuses.equals(List.of(409,200)),statuses::toString);
        }
        assertFalse(db.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM assignment a JOIN vehicle v ON v.id=a.vehicle_id
                  WHERE v.id=? AND v.status='INACTIVE' AND a.status='HELD')
                """,Boolean.class,vehicle));
    }

    @Test
    void elapsedPickupCannotCreateOrReplaceAHoldAfterRouting() throws Exception {
        availableSedan();
        UUID existing = create(customer,sedan,"2035-01-01T10:00");
        UUID originalHold = assignment(existing,"HELD");
        long originalBookingCount = count("booking");
        long originalAssignmentCount = count("assignment");
        long originalNotificationCount = count("notification");
        var delayed = input(sedan,"2035-01-01T11:00");
        delayed.put("pickup", Map.of("address","Delayed Fixture","latitude",5,"longitude",101));

        post("/api/bookings",customer,delayed).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("The pickup slot passed while checking availability. Select a new pickup time"));
        TIME.set(NOW);
        send("PUT","/api/bookings/"+existing,customer,Map.of("booking",delayed)).andExpect(status().isConflict());
        assertEquals(originalHold, assignment(existing,"HELD"));
        assertEquals(originalBookingCount,count("booking"));
        assertEquals(originalAssignmentCount,count("assignment"));
        assertEquals(originalNotificationCount,count("notification"));
    }

    @Test
    void vehicleDeactivationAndReassignmentRespectTheSameLock() throws Exception {
        UUID originalVehicle = availableSedan();
        UUID booking = approved("2035-01-01T11:00");
        UUID original = assignment(booking,"CONFIRMED");
        UUID replacement = availableSedan();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var reassigned = executor.submit(() -> post("/api/bookings/"+booking+"/reassign",admin,
                    Map.of("expectedAssignmentId",original,"replacementVehicleId",replacement))
                    .andReturn().getResponse().getStatus());
            var deactivated = executor.submit(() -> send("PATCH","/api/vehicles/"+replacement,admin,Map.of("status","INACTIVE"))
                    .andReturn().getResponse().getStatus());
            var statuses = List.of(reassigned.get(),deactivated.get());
            assertTrue(statuses.equals(List.of(200,409)) || statuses.equals(List.of(409,200)),statuses::toString);
            assertEquals(statuses.getFirst() == 200 ? replacement : originalVehicle, liveVehicle(booking,"CONFIRMED"));
        }
        assertEquals(assignment(booking,"CONFIRMED"), db.queryForObject(
                "SELECT assignment_id FROM trip WHERE booking_id=?",UUID.class,booking));
    }

    UUID created(ResultActions request) throws Exception {
        var response = request.andExpect(status().isCreated()).andReturn().getResponse();
        return UUID.fromString(json.readTree(response.getContentAsByteArray()).get("id").asText());
    }

    UUID liveVehicle(UUID booking, String status) {
        return db.queryForObject("SELECT vehicle_id FROM assignment WHERE booking_id=? AND status=?", UUID.class, booking, status);
    }

    ResultActions send(String method, String path, UUID actor, Map<String,?> body) throws Exception {
        return mvc.perform(request(org.springframework.http.HttpMethod.valueOf(method),path)
                .header("Authorization", token(actor)).contentType("application/json").content(json.writeValueAsBytes(body)));
    }

    Map<String, Object> input(UUID category, String pickup) {
        var body = new HashMap<String,Object>();
        body.put("pickup",Map.of("address","Origin","latitude",3,"longitude",101));
        body.put("dropoff",Map.of("address","Destination","latitude",4,"longitude",102));
        body.put("pickupAt",pickup); body.put("passengers",2); body.put("categoryId",category);
        body.put("luggage",Map.of("small",1,"medium",1,"large",0));
        return body;
    }

    ResultActions post(String path, UUID actor, Map<String, ?> body) throws Exception {
        return mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path)
                .header("Authorization", token(actor)).contentType("application/json").content(json.writeValueAsBytes(body)));
    }

    String token(UUID actor) {
        return "Bearer " + Jwts.builder().issuer("diladrive-v2").audience().add("diladrive-v2-api").and()
                .subject(actor.toString()).expiration(Date.from(Instant.now().plusSeconds(300))).signWith(KEY).compact();
    }

    UUID account(String role, String status) {
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO account(id,email,password_hash,full_name,role,status) VALUES (?,?, 'fixture','Test',?,?)",
                id, id + "@example.test", role, status);
        return id;
    }

    UUID customer(String verification, String status) {
        UUID id = account("CUSTOMER", status);
        db.update("""
                INSERT INTO customer(account_id,customer_type,verification_status,verified_by,verified_at,rejection_reason)
                VALUES (?,'INDIVIDUAL',?,?,?,?)
                """, id, verification,
                verification.equals("PENDING") ? null : admin,
                verification.equals("PENDING") ? null : java.sql.Timestamp.from(NOW),
                verification.equals("REJECTED") ? "Fixture reason" : null);
        return id;
    }

    UUID vehicle(UUID category, int passengers, int luggage, String status, String driverStatus, String licence, String roadtax) {
        UUID driver = account("DRIVER", driverStatus);
        db.update("""
                INSERT INTO driver(account_id,ic_number,ic_image_url,licence_number,licence_image_url,licence_expiry_date)
                VALUES (?,?,'fixture','L','fixture',CAST(? AS date))
                """, driver, driver.toString().substring(0, 24), licence);
        return db.queryForObject("""
                INSERT INTO vehicle(driver_id,category_id,plate_number,brand,model,passenger_capacity,luggage_capacity,
                roadtax_image_url,roadtax_expiry_date,status)
                VALUES (?,?,?,'Fixture','Model',?,?,'fixture',CAST(? AS date),?) RETURNING id
                """, UUID.class, driver, category, UUID.randomUUID().toString(), passengers, luggage, roadtax, status);
    }

    long count(String table) {
        return db.queryForObject("SELECT count(*) FROM " + table, Long.class);
    }
}
