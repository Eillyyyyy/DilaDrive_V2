package com.diladrive;

import java.util.Base64;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.http.HttpMethod;
import java.util.Map;
import java.util.UUID;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "DILADRIVE_RUN_DB_TESTS", matches = "true")
class Phase3IntegrationTest {
    private static final String KEY = Base64.getEncoder().encodeToString(Jwts.SIG.HS256.key().build().getEncoded());
    private static final String PASSWORD = UUID.randomUUID().toString();

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired PasswordEncoder encoder;
    @org.springframework.beans.factory.annotation.Value("${diladrive.files.root}") String filesRoot;
    private UUID temporarySuperAdmin;

    @AfterEach
    void removeTemporarySuperAdmin() {
        if (temporarySuperAdmin != null) {
            db.update("DELETE FROM account WHERE id=?", temporarySuperAdmin);
        }
    }

    @DynamicPropertySource
    static void settings(DynamicPropertyRegistry properties) {
        properties.add("diladrive.security.jwt.secret-base64", () -> KEY);
    }

    @Test
    void loginAndLogoutRevokeTheIssuedJwtAndOwnedDevice() throws Exception {
        var active = fixture("DRIVER", "ACTIVE");
        var foreign = fixture("DRIVER", "ACTIVE");
        String ownedToken = UUID.randomUUID().toString();
        String otherToken = UUID.randomUUID().toString();
        db.update("INSERT INTO device_token(account_id,token,platform) VALUES (?,?,'ANDROID'),(?,?,'ANDROID')",
                active, ownedToken, foreign, otherToken);
        String first = login(active + "@EXAMPLE.TEST", PASSWORD);
        String second = login(active + "@example.test", PASSWORD);
        mvc.perform(post("/api/auth/logout").header("Authorization", first)
                .contentType("application/json").content(json.writeValueAsString(Map.of("deviceToken", ownedToken))))
                .andExpect(status().isNoContent());
        assertEquals(Boolean.TRUE, db.queryForObject("SELECT revoked_at IS NOT NULL FROM device_token WHERE token=?", Boolean.class, ownedToken));
        mvc.perform(post("/api/auth/logout").header("Authorization", first)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/logout").header("Authorization", second)
                .contentType("application/json").content(json.writeValueAsString(Map.of("deviceToken", otherToken))))
                .andExpect(status().isNoContent());
        assertEquals(Boolean.FALSE, db.queryForObject("SELECT revoked_at IS NOT NULL FROM device_token WHERE token=?", Boolean.class, otherToken));
    }

    @Test
    void loginRejectsWrongPasswordAndInactiveAccounts() throws Exception {
        var inactive = fixture("DRIVER", "INACTIVE");
        var active = fixture("DRIVER", "ACTIVE");
        String message = "Unable to sign in. Check your email and password. If you still cannot sign in, contact your administrator.";
        loginRequest(inactive + "@example.test", PASSWORD).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value(message));
        loginRequest(active + "@example.test", UUID.randomUUID().toString()).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value(message));
        loginRequest(UUID.randomUUID() + "@example.test", PASSWORD).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value(message));
    }

    @Test
    void registersCustomerAtomicallyAndRejectsDuplicateAndIncompleteCorporate() throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        register(email.toUpperCase(), Map.of("type", "CORPORATE", "companyName", "College", "companyAddress", "KL", "contactPerson", "Contact"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.role").value("CUSTOMER")).andExpect(jsonPath("$.passwordHash").doesNotExist());
        assertEquals("PENDING", db.queryForObject("""
                SELECT c.verification_status FROM customer c JOIN account a ON a.id=c.account_id WHERE a.email=?
                """, String.class, email));
        assertTrue(encoder.matches(PASSWORD, db.queryForObject("SELECT password_hash FROM account WHERE email=?", String.class, email)));
        register(email, Map.of("type", "INDIVIDUAL")).andExpect(status().isConflict());
        String invalid = UUID.randomUUID() + "@example.test";
        register(invalid, Map.of("type", "CORPORATE", "companyName", "Company")).andExpect(status().isBadRequest());
        assertEquals(0, db.queryForObject("SELECT count(*) FROM account WHERE email=?", Integer.class, invalid));
    }

    @Test
    void createsStaffWithinRoleBoundariesAndRollsBackDuplicateDriver() throws Exception {
        String admin = login(fixture("ADMIN", "ACTIVE") + "@example.test", PASSWORD);
        temporarySuperAdmin = fixture("SUPER_ADMIN", "ACTIVE");
        String superAdmin = login(temporarySuperAdmin + "@example.test", PASSWORD);
        String staffEmail = UUID.randomUUID() + "@example.test";
        staff(admin, staffEmail, "ADMIN", null).andExpect(status().isForbidden());
        staff(superAdmin, staffEmail, "ADMIN", null).andExpect(status().isCreated());
        staff(superAdmin, UUID.randomUUID() + "@example.test", "SUPER_ADMIN", null).andExpect(status().isForbidden());
        Map<String, String> driver = Map.of("icNumber", UUID.randomUUID().toString().substring(0, 24),
                "licenceNumber", "LIC",
                "licenceExpiryDate", "2035-01-01");
        String driverEmail = UUID.randomUUID() + "@example.test";
        staff(admin, driverEmail, "DRIVER", driver).andExpect(status().isCreated());
        assertTrue(db.queryForObject("""
                SELECT d.ic_image_url FROM driver d JOIN account a ON a.id=d.account_id WHERE a.email=?
                """, String.class, driverEmail).endsWith(".png"));
        String duplicateEmail = UUID.randomUUID() + "@example.test";
        long filesBefore = storedFileCount();
        staff(admin, duplicateEmail, "DRIVER", driver).andExpect(status().isConflict());
        assertEquals(0, db.queryForObject("SELECT count(*) FROM account WHERE email=?", Integer.class, duplicateEmail));
        assertEquals(filesBefore, storedFileCount());
    }

    @Test
    void searchesCustomerStateAndHidesPrivilegedStaffFromRegularAdmin() throws Exception {
        UUID adminId = fixture("ADMIN", "ACTIVE");
        String admin = login(adminId + "@example.test", PASSWORD);
        UUID hidden = db.queryForObject("SELECT id FROM account WHERE role='SUPER_ADMIN' LIMIT 1", UUID.class);
        mvc.perform(get("/api/accounts/" + hidden).header("Authorization", admin)).andExpect(status().isNotFound());
        mvc.perform(get("/api/accounts?role=SUPER_ADMIN").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
        String email = UUID.randomUUID() + "@example.test";
        register(email, Map.of("type", "INDIVIDUAL")).andExpect(status().isCreated());
        mvc.perform(get("/api/accounts").param("search", email.toUpperCase()).param("role", "CUSTOMER")
                        .param("status", "ACTIVE").param("verificationStatus", "PENDING").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));
        Map<String, Object> spoof = Map.of("identity", identity(UUID.randomUUID() + "@example.test"), "role", "DRIVER",
                "driver", Map.of("icNumber", "BAD", "icImageKey", "../private.png", "licenceNumber", "LIC",
                        "licenceExpiryDate", "2035-01-01"));
        mvc.perform(post("/api/accounts").header("Authorization", admin).contentType("application/json")
                .content(json.writeValueAsString(spoof))).andExpect(status().isBadRequest());
    }

    private long storedFileCount() throws Exception {
        try (var paths = java.nio.file.Files.list(java.nio.file.Path.of(filesRoot))) {
            return paths.count();
        }
    }

    private Map<String, String> identity(String email) {
        return Map.of("email", email, "password", PASSWORD, "fullName", "Test Account");
    }

    @Test
    void viewsOwnProfileAndRestrictsListingAndCrossAccountAccess() throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        var registration = register(email, Map.of("type", "INDIVIDUAL")).andExpect(status().isCreated()).andReturn();
        String id = json.readTree(registration.getResponse().getContentAsString()).get("id").asText();
        String customer = login(email, PASSWORD);
        String admin = login(fixture("ADMIN", "ACTIVE") + "@example.test", PASSWORD);
        mvc.perform(get("/api/accounts/me").header("Authorization", customer)).andExpect(status().isOk())
                .andExpect(jsonPath("$.account.id").value(id))
                .andExpect(jsonPath("$.customer.verificationStatus").value("PENDING"))
                .andExpect(jsonPath("$.account.passwordHash").doesNotExist());
        mvc.perform(get("/api/accounts/" + UUID.randomUUID()).header("Authorization", customer)).andExpect(status().isForbidden());
        mvc.perform(get("/api/accounts").header("Authorization", customer)).andExpect(status().isForbidden());
        mvc.perform(get("/api/accounts/" + id).header("Authorization", admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.account.email").value(email));
        mvc.perform(get("/api/accounts/" + UUID.randomUUID()).header("Authorization", admin)).andExpect(status().isNotFound());
        mvc.perform(get("/api/accounts?size=1").header("Authorization", admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1));
        mvc.perform(get("/api/accounts?size=101").header("Authorization", admin)).andExpect(status().isBadRequest());
    }

    private org.springframework.test.web.servlet.ResultActions register(String email, Map<String, String> customer) throws Exception {
        return mvc.perform(post("/api/accounts/register").contentType("application/json")
                .content(json.writeValueAsString(Map.of("identity", identity(email), "customer", customer))));
    }

    private org.springframework.test.web.servlet.ResultActions staff(String jwt, String email, String role,
                                                                   Map<String, String> driver) throws Exception {
        Map<String, Object> data = new java.util.HashMap<>(Map.of("identity", identity(email), "role", role));
        if (driver != null) {
            data.put("driver", driver);
            return mvc.perform(multipart("/api/accounts").file(jsonPart(data))
                    .file(image("icImage")).file(image("licenceImage")).header("Authorization", jwt));
        }
        return mvc.perform(post("/api/accounts").header("Authorization", jwt).contentType("application/json")
                .content(json.writeValueAsString(data)));
    }

    @Test
    void updatesOwnedProfilesAndRollsBackInvalidChanges() throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        register(email, Map.of("type", "CORPORATE", "companyName", "College",
                "companyAddress", "KL", "contactPerson", "Contact")).andExpect(status().isCreated());
        String jwt = login(email, PASSWORD);
        update("/api/accounts/me", jwt, Map.of("fullName", "Updated", "phone", "012",
                "customer", Map.of("companyName", "New College", "companyAddress", "PJ", "contactPerson", "New Contact")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.customer.companyName").value("New College"));
        assertEquals("Updated|New College", db.queryForObject("""
                SELECT a.full_name || '|' || c.company_name FROM customer c JOIN account a ON a.id=c.account_id WHERE a.email=?
                """, String.class, email));
        update("/api/accounts/me", jwt, Map.of("fullName", "Must roll back", "customer", Map.of("companyName", "Incomplete")))
                .andExpect(status().isBadRequest());
        assertEquals("Updated", db.queryForObject("SELECT full_name FROM account WHERE email=?", String.class, email));
        update("/api/accounts/" + fixture("ADMIN", "ACTIVE"), jwt, Map.of("fullName", "Forbidden")).andExpect(status().isForbidden());
        var adminId = fixture("ADMIN", "ACTIVE");
        String admin = login(adminId + "@example.test", PASSWORD);
        update("/api/accounts/" + fixture("ADMIN", "ACTIVE"), admin, Map.of("fullName", "Forbidden")).andExpect(status().isForbidden());
    }

    @Test
    void driverCanReadAndUpdateOwnLicenceWithoutExposingPrivateKeys() throws Exception {
        String admin = login(fixture("ADMIN", "ACTIVE") + "@example.test", PASSWORD);
        String email = UUID.randomUUID() + "@example.test";
        var driver = Map.of("icNumber", UUID.randomUUID().toString().substring(0, 24),
                "licenceNumber", "LIC",
                "licenceExpiryDate", "2035-01-01");
        staff(admin, email, "DRIVER", driver).andExpect(status().isCreated());
        String jwt = login(email, PASSWORD);
        mvc.perform(get("/api/accounts/me").header("Authorization", jwt)).andExpect(status().isOk())
                .andExpect(jsonPath("$.driver.licenceNumber").value("LIC"))
                .andExpect(jsonPath("$.driver.icNumber").doesNotExist()).andExpect(jsonPath("$.driver.icImageKey").doesNotExist());
        String id = db.queryForObject("SELECT id FROM account WHERE email=?", UUID.class, email).toString();
        String path = "/api/accounts/" + id + "/documents/LICENCE";
        mvc.perform(get(path).header("Authorization", jwt)).andExpect(status().isOk());
        mvc.perform(get(path + "?download=true").header("Authorization", admin)).andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", "attachment; filename=\"licence.png\""));
        String customer = login(fixture("CUSTOMER", "ACTIVE") + "@example.test", PASSWORD);
        mvc.perform(get(path).header("Authorization", customer)).andExpect(status().isForbidden());
        mvc.perform(multipart(HttpMethod.PATCH, "/api/accounts/me").file(jsonPart(Map.of("driver", Map.of(
                "licenceNumber", "NEW-LIC", "licenceExpiryDate", "2036-01-01"))))
                .file(image("licenceImage")).header("Authorization", jwt))
                .andExpect(status().isOk()).andExpect(jsonPath("$.driver.licenceNumber").value("NEW-LIC"))
                .andExpect(jsonPath("$.driver.licenceImageKey").doesNotExist());
        assertEquals("NEW-LIC", db.queryForObject("""
                SELECT d.licence_number FROM driver d JOIN account a ON a.id=d.account_id WHERE a.email=?
                """, String.class, email));
    }

    private org.springframework.test.web.servlet.ResultActions update(String path, String jwt, Map<String, ?> data) throws Exception {
        return mvc.perform(patch(path).header("Authorization", jwt).contentType("application/json")
                .content(json.writeValueAsString(data)));
    }

    @Test
    void rejectsWithReasonAndCommitsVerificationAndNotification() throws Exception {
        String email = UUID.randomUUID() + "@example.test";
        String id = registerId(email);
        String customer = login(email, PASSWORD);
        UUID adminId = fixture("ADMIN", "ACTIVE");
        String admin = login(adminId + "@example.test", PASSWORD);
        verify(id, customer, Map.of("decision", "VERIFIED")).andExpect(status().isForbidden());
        verify(id, admin, Map.of("decision", "REJECTED", "reason", " ")).andExpect(status().isBadRequest());
        assertEquals(0, notificationCount(id));
        verify(id, admin, Map.of("decision", "REJECTED", "reason", " Missing records "))
                .andExpect(status().isOk()).andExpect(jsonPath("$.customer.verificationStatus").value("REJECTED"))
                .andExpect(jsonPath("$.customer.rejectionReason").value("Missing records"))
                .andExpect(jsonPath("$.customer.verifiedBy").value(adminId.toString()));
        assertEquals("REJECTED|Missing records|true", db.queryForObject("""
                SELECT verification_status || '|' || rejection_reason || '|' || (verified_at IS NOT NULL)::text
                FROM customer WHERE account_id=?
                """, String.class, UUID.fromString(id)));
        assertEquals(1, notificationCount(id));
        verify(id, admin, Map.of("decision", "VERIFIED")).andExpect(status().isConflict());
        assertEquals(1, notificationCount(id));
    }

    @Test
    void serializesConcurrentVerificationAndSavesOnlyOneNotification() throws Exception {
        String id = registerId(UUID.randomUUID() + "@example.test");
        String admin = login(fixture("ADMIN", "ACTIVE") + "@example.test", PASSWORD);
        try (var executor = java.util.concurrent.Executors.newVirtualThreadPerTaskExecutor()) {
            var approval = executor.submit(() -> verify(id, admin, Map.of("decision", "VERIFIED")).andReturn().getResponse().getStatus());
            var rejection = executor.submit(() -> verify(id, admin, Map.of("decision", "REJECTED", "reason", "Missing"))
                    .andReturn().getResponse().getStatus());
            assertEquals(java.util.List.of(200, 409), java.util.stream.Stream.of(approval.get(), rejection.get()).sorted().toList());
        }
        assertEquals(1, notificationCount(id));
    }

    @Test
    void rollsBackVerificationIfNotificationCannotBePersisted() throws Exception {
        UUID id = UUID.fromString(registerId(UUID.randomUUID() + "@example.test"));
        String admin = login(fixture("ADMIN", "ACTIVE") + "@example.test", PASSWORD);
        db.execute("ALTER TABLE notification ADD CONSTRAINT phase3_test_reject_notification "
                + "CHECK (account_id <> '" + id + "'::uuid) NOT VALID");
        try {
            verify(id.toString(), admin, Map.of("decision", "VERIFIED"))
                    .andExpect(status().isInternalServerError());
            assertEquals("PENDING", db.queryForObject("SELECT verification_status FROM customer WHERE account_id=?",
                    String.class, id));
            assertEquals(0, notificationCount(id.toString()));
        } finally {
            db.execute("ALTER TABLE notification DROP CONSTRAINT phase3_test_reject_notification");
        }
    }

    private String registerId(String email) throws Exception {
        var result = register(email, Map.of("type", "INDIVIDUAL")).andExpect(status().isCreated()).andReturn();
        return json.readTree(result.getResponse().getContentAsString()).get("id").asText();
    }

    private int notificationCount(String id) {
        return db.queryForObject("SELECT count(*) FROM notification WHERE account_id=? AND type='ACCOUNT_VERIFICATION'",
                Integer.class, UUID.fromString(id));
    }

    private org.springframework.test.web.servlet.ResultActions verify(String id, String jwt, Map<String, String> decision) throws Exception {
        return mvc.perform(post("/api/accounts/" + id + "/verification").header("Authorization", jwt)
                .contentType("application/json").content(json.writeValueAsString(decision)));
    }

    private UUID fixture(String role, String status) {
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO account(id,email,password_hash,full_name,role,status) VALUES (?,?,?,'Test',?,?)",
                id, id + "@example.test", encoder.encode(PASSWORD), role, status);
        return id;
    }

    private String login(String email, String password) throws Exception {
        var result = loginRequest(email, password).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store")).andReturn();
        return "Bearer " + json.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private org.springframework.test.web.servlet.ResultActions loginRequest(String email, String password) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email", email, "password", password))));
    }
    private MockMultipartFile jsonPart(Object value) throws Exception {
        return new MockMultipartFile("account", "", "application/json", json.writeValueAsBytes(value));
    }

    static MockMultipartFile image(String part) throws Exception {
        var bytes = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(new java.awt.image.BufferedImage(3, 3, java.awt.image.BufferedImage.TYPE_INT_RGB), "png", bytes);
        return new MockMultipartFile(part, "fixture.png", "image/png", bytes.toByteArray());
    }

}
