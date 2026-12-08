package com.diladrive;

import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicReference;

import com.diladrive.service.NotificationCreated;
import com.diladrive.service.PushGateway;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Phase 11B.5 device token and push delivery rules against an isolated PostgreSQL database.
 * Firebase is replaced by a recording gateway: these tests prove what the server asks FCM to send,
 * not that a device displays it.
 */
@SpringBootTest(properties = {"diladrive.scheduling.buffer-minutes=15", "diladrive.push.enabled=false"})
@AutoConfigureMockMvc
@Import(Phase11PushIntegrationTest.PushFixture.class)
@EnabledIfEnvironmentVariable(named = "DILADRIVE_RUN_DB_TESTS", matches = "true")
class Phase11PushIntegrationTest {
    private static final javax.crypto.SecretKey KEY = Jwts.SIG.HS256.key().build();
    private static final String DEVICE = "/api/notifications/device-token";

    static final List<Sent> SENT = new CopyOnWriteArrayList<>();
    static final AtomicReference<PushGateway.Outcome> NEXT = new AtomicReference<>(PushGateway.Outcome.SENT);

    record Sent(String token, PushGateway.Message message) {
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class PushFixture {
        @Bean @Primary PushGateway recordingGateway() {
            return (token, message) -> {
                SENT.add(new Sent(token, message));
                PushGateway.Outcome outcome = NEXT.get();
                if (outcome == null) throw new IllegalStateException("simulated Firebase outage");
                return outcome;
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

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired ApplicationEventPublisher events;
    @Autowired PlatformTransactionManager transactions;

    @BeforeEach
    void reset() {
        SENT.clear();
        NEXT.set(PushGateway.Outcome.SENT);
    }

    @Test
    void registrationRequiresAnActiveCustomerOrDriverAndValidAndroidInput() throws Exception {
        mvc.perform(put(DEVICE).contentType("application/json").content("{\"token\":\"t\",\"platform\":\"ANDROID\"}"))
                .andExpect(status().isUnauthorized());
        for (String role : List.of("ADMIN", "SUPER_ADMIN")) {
            register(account(role, "ACTIVE"), token(), null).andExpect(status().isForbidden());
        }
        register(account("CUSTOMER", "INACTIVE"), token(), null).andExpect(status().isUnauthorized());
        UUID customer = account("CUSTOMER", "ACTIVE");
        send("PUT", customer, Map.of("token", token(), "platform", "IOS")).andExpect(status().isBadRequest());
        send("PUT", customer, Map.of("token", " ", "platform", "ANDROID")).andExpect(status().isBadRequest());
        send("PUT", customer, Map.of("token", "x".repeat(4097), "platform", "ANDROID")).andExpect(status().isBadRequest());
        send("PUT", customer, Map.of("token", token(), "platform", "BLACKBERRY")).andExpect(status().isBadRequest());
        send("PUT", customer, Map.of("token", token())).andExpect(status().isBadRequest());
        assertEquals(0, ownedTokens(customer));
        assertEquals(0, db.queryForObject("SELECT count(*) FROM device_token d JOIN account a ON a.id=d.account_id "
                + "WHERE a.role IN ('ADMIN','SUPER_ADMIN')", Long.class));
    }

    @Test
    void registrationIsIdempotentAndRefreshRevokesOnlyTheCallersPreviousToken() throws Exception {
        UUID customer = account("CUSTOMER", "ACTIVE");
        UUID other = account("DRIVER", "ACTIVE");
        String first = token();
        String foreign = token();
        register(customer, first, null).andExpect(status().isNoContent());
        register(customer, first, null).andExpect(status().isNoContent());
        register(other, foreign, null).andExpect(status().isNoContent());
        assertEquals(1, db.queryForObject("SELECT count(*) FROM device_token WHERE token=?", Long.class, first));

        String refreshed = token();
        register(customer, refreshed, first).andExpect(status().isNoContent());
        assertTrue(revoked(first));
        assertFalse(revoked(refreshed));
        // A previousToken the caller does not own is ignored.
        register(customer, token(), foreign).andExpect(status().isNoContent());
        assertFalse(revoked(foreign));
        assertEquals(other, owner(foreign));
    }

    @Test
    void sharedDeviceTokenMovesToTheAccountNowSignedIn() throws Exception {
        UUID customer = account("CUSTOMER", "ACTIVE");
        UUID driver = account("DRIVER", "ACTIVE");
        String device = token();
        register(customer, device, null).andExpect(status().isNoContent());
        register(driver, device, null).andExpect(status().isNoContent());
        assertEquals(driver, owner(device));

        commit(event(customer));
        commit(event(driver));
        awaitSends(1);
        assertEquals(1, SENT.size());
        assertEquals(driver.toString(), SENT.get(0).message().accountId());
    }

    @Test
    void unregisterAndLogoutRevokeOnlyTokensTheCallerOwns() throws Exception {
        UUID customer = account("CUSTOMER", "ACTIVE");
        UUID intruder = account("CUSTOMER", "ACTIVE");
        String device = token();
        register(customer, device, null).andExpect(status().isNoContent());

        send("DELETE", intruder, Map.of("token", device)).andExpect(status().isNoContent());
        assertFalse(revoked(device));
        send("DELETE", customer, Map.of("token", device)).andExpect(status().isNoContent());
        assertTrue(revoked(device));
        send("DELETE", customer, Map.of("token", "never-registered")).andExpect(status().isNoContent());

        String second = token();
        register(customer, second, null).andExpect(status().isNoContent());
        mvc.perform(post("/api/auth/logout").header("Authorization", sessionToken(intruder))
                        .contentType("application/json").content(json.writeValueAsBytes(Map.of("deviceToken", second))))
                .andExpect(status().isNoContent());
        assertFalse(revoked(second));
        mvc.perform(post("/api/auth/logout").header("Authorization", sessionToken(customer))
                        .contentType("application/json").content(json.writeValueAsBytes(Map.of("deviceToken", second))))
                .andExpect(status().isNoContent());
        assertTrue(revoked(second));
        // A re-login re-registers the same token and reactivates it.
        register(customer, second, null).andExpect(status().isNoContent());
        assertFalse(revoked(second));
    }

    @Test
    void verificationPushMirrorsTheCommittedInboxRowWithAMinimalPayload() throws Exception {
        UUID admin = account("ADMIN", "ACTIVE");
        UUID customer = pendingCustomer();
        String device = token();
        register(customer, device, null).andExpect(status().isNoContent());

        send("POST", admin, "/api/accounts/" + customer + "/verification", Map.of("decision", "VERIFIED"))
                .andExpect(status().isOk());
        awaitSends(1);
        var sent = SENT.get(0);
        UUID inbox = db.queryForObject("SELECT id FROM notification WHERE account_id=? AND type='ACCOUNT_VERIFICATION'",
                UUID.class, customer);
        assertEquals(device, sent.token());
        assertEquals(inbox.toString(), sent.message().notificationId());
        assertEquals(customer.toString(), sent.message().accountId());
        assertEquals("ACCOUNT_VERIFICATION", sent.message().type());
        assertNull(sent.message().targetRoute());
        assertEquals("Account verification", sent.message().title());
        assertEquals("Your customer account was verified.", sent.message().body());
    }

    @Test
    void firebaseFailureKeepsTheInboxRowAndTheBusinessChange() throws Exception {
        UUID admin = account("ADMIN", "ACTIVE");
        UUID customer = pendingCustomer();
        register(customer, token(), null).andExpect(status().isNoContent());
        NEXT.set(null);

        send("POST", admin, "/api/accounts/" + customer + "/verification", Map.of("decision", "REJECTED", "reason", "Fixture"))
                .andExpect(status().isOk());
        awaitSends(1);
        assertEquals("REJECTED", db.queryForObject("SELECT verification_status FROM customer WHERE account_id=?",
                String.class, customer));
        assertEquals(1, db.queryForObject("SELECT count(*) FROM notification WHERE account_id=?", Long.class, customer));
    }

    @Test
    void rolledBackTransactionsSendNothing() throws Exception {
        UUID customer = account("CUSTOMER", "ACTIVE");
        UUID marker = account("DRIVER", "ACTIVE");
        register(customer, token(), null).andExpect(status().isNoContent());
        register(marker, token(), null).andExpect(status().isNoContent());

        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            events.publishEvent(event(customer));
            status.setRollbackOnly();
        });
        commit(event(marker));
        awaitSends(1);
        assertEquals(List.of(marker.toString()), SENT.stream().map(s -> s.message().accountId()).toList());
    }

    @Test
    void inactiveAdminAndRevokedRecipientsReceiveNothing() throws Exception {
        UUID admin = account("ADMIN", "ACTIVE");
        UUID inactive = account("CUSTOMER", "ACTIVE");
        UUID revokedCustomer = account("CUSTOMER", "ACTIVE");
        UUID marker = account("DRIVER", "ACTIVE");
        insertToken(admin, token());
        register(inactive, token(), null).andExpect(status().isNoContent());
        db.update("UPDATE account SET status='INACTIVE' WHERE id=?", inactive);
        String gone = token();
        register(revokedCustomer, gone, null).andExpect(status().isNoContent());
        send("DELETE", revokedCustomer, Map.of("token", gone)).andExpect(status().isNoContent());
        register(marker, token(), null).andExpect(status().isNoContent());

        commit(event(admin));
        commit(event(inactive));
        commit(event(revokedCustomer));
        commit(event(marker));
        awaitSends(1);
        assertEquals(List.of(marker.toString()), SENT.stream().map(s -> s.message().accountId()).toList());
    }

    @Test
    void unregisteredTokensAreRevokedAfterDelivery() throws Exception {
        UUID driver = account("DRIVER", "ACTIVE");
        String dead = token();
        register(driver, dead, null).andExpect(status().isNoContent());
        NEXT.set(PushGateway.Outcome.INVALID_TOKEN);
        commit(event(driver));
        awaitSends(1);
        long deadline = System.currentTimeMillis() + 5000;
        while (!revoked(dead) && System.currentTimeMillis() < deadline) Thread.sleep(25);
        assertTrue(revoked(dead));
    }

    private NotificationCreated event(UUID account) {
        return new NotificationCreated(UUID.randomUUID(), account, "BOOKING_APPROVED", "Booking approved",
                "Booking approved for booking FIXTURE", "/bookings/" + UUID.randomUUID());
    }

    private void commit(NotificationCreated event) {
        new TransactionTemplate(transactions).executeWithoutResult(status -> events.publishEvent(event));
    }

    private void awaitSends(int expected) throws InterruptedException {
        long deadline = System.currentTimeMillis() + 5000;
        while (SENT.size() < expected && System.currentTimeMillis() < deadline) Thread.sleep(25);
        assertTrue(SENT.size() >= expected, "expected " + expected + " push attempt(s), saw " + SENT.size());
        Thread.sleep(150); // let a wrongly queued extra send surface before asserting exact counts
    }

    private ResultActions register(UUID actor, String token, String previous) throws Exception {
        var body = new java.util.HashMap<String, Object>(Map.of("token", token, "platform", "ANDROID"));
        if (previous != null) body.put("previousToken", previous);
        return send("PUT", actor, body);
    }

    private ResultActions send(String method, UUID actor, Map<String, ?> body) throws Exception {
        return send(method, actor, DEVICE, body);
    }

    private ResultActions send(String method, UUID actor, String path, Map<String, ?> body) throws Exception {
        return mvc.perform(request(org.springframework.http.HttpMethod.valueOf(method), path)
                .header("Authorization", sessionToken(actor)).contentType("application/json")
                .content(json.writeValueAsBytes(body)));
    }

    private String sessionToken(UUID actor) {
        return "Bearer " + Jwts.builder().issuer("diladrive-v2").audience().add("diladrive-v2-api").and()
                .id(UUID.randomUUID().toString()).subject(actor.toString())
                .expiration(Date.from(Instant.now().plusSeconds(300))).signWith(KEY).compact();
    }

    private static String token() {
        return "fixture-" + UUID.randomUUID();
    }

    private UUID account(String role, String status) {
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO account(id,email,password_hash,full_name,role,status) VALUES (?,?, 'fixture','Test',?,?)",
                id, id + "@example.test", role, status);
        return id;
    }

    private UUID pendingCustomer() {
        UUID id = account("CUSTOMER", "ACTIVE");
        db.update("INSERT INTO customer(account_id,customer_type,verification_status) VALUES (?,'INDIVIDUAL','PENDING')", id);
        return id;
    }

    private void insertToken(UUID account, String token) {
        db.update("INSERT INTO device_token(account_id,token,platform) VALUES (?,?,'ANDROID')", account, token);
    }

    private boolean revoked(String token) {
        return db.queryForObject("SELECT revoked_at IS NOT NULL FROM device_token WHERE token=?", Boolean.class, token);
    }

    private UUID owner(String token) {
        return db.queryForObject("SELECT account_id FROM device_token WHERE token=?", UUID.class, token);
    }

    private long ownedTokens(UUID account) {
        return db.queryForObject("SELECT count(*) FROM device_token WHERE account_id=?", Long.class, account);
    }
}
