package com.diladrive;

import java.sql.SQLException;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.diladrive.service.SuperAdminBootstrapService;
import com.diladrive.model.VehicleCategory;

import io.jsonwebtoken.Jwts;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Import(FoundationIntegrationTest.ProbeController.class)
@EnabledIfEnvironmentVariable(named = "DILADRIVE_RUN_DB_TESTS", matches = "true")
class FoundationIntegrationTest {
    private static final javax.crypto.SecretKey KEY = Jwts.SIG.HS256.key().build();
    private static final String ISSUER = "integration-test";
    private static final String AUDIENCE = "integration-test-api";
    private final UUID customer = UUID.randomUUID();
    private final UUID other = UUID.randomUUID();

    @Autowired private MockMvc mvc;
    @Autowired private JdbcTemplate db;
    @Autowired private EntityManagerFactory entities;
    @Autowired private SuperAdminBootstrapService bootstrap;

    @DynamicPropertySource
    static void webTestSettings(DynamicPropertyRegistry settings) {
        settings.add("diladrive.security.jwt.secret-base64", () -> Base64.getEncoder().encodeToString(KEY.getEncoded()));
        settings.add("diladrive.security.jwt.issuer", () -> ISSUER);
        settings.add("diladrive.security.jwt.audience", () -> AUDIENCE);
    }

    @BeforeEach
    void createAccounts() {
        insertCustomer(customer, "ACTIVE");
        insertCustomer(other, "INACTIVE");
    }

    @AfterEach
    void removeAccounts() {
        db.update("DELETE FROM account WHERE id IN (?, ?)", customer, other);
    }

    @Test
    void flywayAndHibernateValidateTheApprovedSchemaAndReadPricing() {
        assertEquals(List.of("1", "2", "3"), db.queryForList(
                "SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank", String.class));
        assertEquals(14, entities.getMetamodel().getEntities().size());
        assertEquals(14, db.queryForObject("""
                SELECT count(*) FROM pg_tables WHERE schemaname='public' AND tablename<>'flyway_schema_history'
                """, Integer.class));
        try (EntityManager em = entities.createEntityManager()) {
            var categories = em.createQuery("select v from VehicleCategory v order by v.maxPassengers", VehicleCategory.class)
                    .getResultList();
            assertEquals(List.of("Sedan", "MPV", "10-seater Van", "14-seater Van", "18-seater Van"),
                    categories.stream().map(VehicleCategory::getName).toList());
            assertTrue(categories.stream().allMatch(category -> category.getRatePerKm() == null));
        }
    }

    @Test
    void bootstrapIsIdempotentThroughTheTransactionalService() {
        String hash = db.queryForObject("SELECT password_hash FROM account WHERE role = 'SUPER_ADMIN'", String.class);
        assertTrue(hash != null && hash.startsWith("$2a$12$"));
        bootstrap.initialize(null, null);
        assertEquals(hash, db.queryForObject("SELECT password_hash FROM account WHERE role = 'SUPER_ADMIN'", String.class));
    }

    @Test
    void deniesMissingInvalidAndInactiveBearerCredentials() throws Exception {
        mvc.perform(get("/test/foundation/" + customer)).andExpect(status().isUnauthorized())
                .andExpect(header().string("WWW-Authenticate", "Bearer"))
                .andExpect(jsonPath("$.detail").value("Sign in to continue."));
        mvc.perform(get("/test/foundation/" + customer).header("Authorization", "Bearer invalid"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Your session has expired or is no longer valid. Sign in again."));
        mvc.perform(get("/test/foundation/" + other).header("Authorization", bearer(other)))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/test/foundation/" + customer)
                        .header("Authorization", bearer(customer, Instant.now().minusSeconds(300))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.detail").value("Your session has expired or is no longer valid. Sign in again."));
    }

    @Test
    void enforcesOwnershipAndReadsCurrentRoleFromDatabase() throws Exception {
        mvc.perform(get("/test/foundation/" + customer).header("Authorization", bearer(customer)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(customer.toString()))
                .andExpect(cookie().doesNotExist("JSESSIONID"));
        mvc.perform(get("/test/foundation/" + other).header("Authorization", bearer(customer)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.detail").value("You do not have access to this action."));
        UUID superAdmin = db.queryForObject("SELECT id FROM account WHERE role = 'SUPER_ADMIN'", UUID.class);
        mvc.perform(get("/test/foundation/" + other).header("Authorization", bearer(superAdmin)))
                .andExpect(status().isOk());
        db.update("UPDATE account SET status = 'INACTIVE' WHERE id = ?", customer);
        mvc.perform(get("/test/foundation/" + customer).header("Authorization", bearer(customer)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void validatesRequestDtosAndFormatsConflictsCentrally() throws Exception {
        mvc.perform(post("/test/foundation").header("Authorization", bearer(customer))
                        .contentType("application/json").content("{\"name\":\"\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errors[0].field").value("name"))
                .andExpect(jsonPath("$.errors[0].code").value("NotBlank"));
        mvc.perform(post("/test/foundation").header("Authorization", bearer(customer))
                        .contentType("application/json").content("{\"name\":\"valid\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.status").value(409));
    }

    private void insertCustomer(UUID id, String status) {
        db.update("INSERT INTO account(id,email,password_hash,full_name,role,status) VALUES (?,?,'fixture','Test','CUSTOMER',?)",
                id, id + "@example.test", status);
    }

    private static String bearer(UUID id) {
        return bearer(id, Instant.now().plusSeconds(300));
    }

    private static String bearer(UUID id, Instant expiration) {
        // An untrusted claim must never grant authority.
        return "Bearer " + Jwts.builder().issuer(ISSUER).audience().add(AUDIENCE).and().subject(id.toString())
                .claim("role", "SUPER_ADMIN").expiration(Date.from(expiration))
                .signWith(KEY).compact();
    }

    @RestController
    public static class ProbeController {
        @GetMapping("/test/foundation/{id}")
        @PreAuthorize("hasRole('ADMIN') or #id == authentication.principal")
        public Map<String, UUID> read(@PathVariable UUID id) {
            return Map.of("id", id);
        }

        @PostMapping("/test/foundation")
        public void submit(@Valid @RequestBody ProbeRequest request) {
            throw new DataIntegrityViolationException("test conflict", new SQLException("fixture-only", "23P01"));
        }
    }

    public record ProbeRequest(@NotBlank String name) {}
}
