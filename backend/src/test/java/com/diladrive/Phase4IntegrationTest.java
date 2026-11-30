package com.diladrive;

import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.Jwts;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@EnabledIfEnvironmentVariable(named = "DILADRIVE_RUN_DB_TESTS", matches = "true")
class Phase4IntegrationTest {
    private static final String KEY = Base64.getEncoder().encodeToString(Jwts.SIG.HS256.key().build().getEncoded());
    private static final String PASSWORD = UUID.randomUUID().toString();
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @Autowired PasswordEncoder encoder;
    @org.springframework.beans.factory.annotation.Value("${diladrive.files.root}") String filesRoot;

    @DynamicPropertySource
    static void settings(DynamicPropertyRegistry props) {
        props.add("diladrive.security.jwt.secret-base64", () -> KEY);
    }

    @Test
    void registersVehicleAndRejectsDuplicateOrInvalidInputs() throws Exception {
        String admin = bearer("ADMIN");
        UUID driver = account("DRIVER", "ACTIVE", true);
        String plate = "AB" + UUID.randomUUID().toString().substring(0, 8);
        Map<String, Object> body = vehicle(driver, " " + plate.toLowerCase() + " ");
        create(admin, body, true).andExpect(status().isCreated()).andExpect(jsonPath("$.registrationNumber").value(plate.toUpperCase()));
        assertEquals(driver, db.queryForObject("SELECT driver_id FROM vehicle WHERE plate_number=?", UUID.class, plate.toUpperCase()));
        create(admin, body, true).andExpect(status().isConflict());
        create(admin, vehicle(driver, plate + "X"), true).andExpect(status().isConflict());
        create(admin, vehicle(UUID.randomUUID(), plate + "Y"), true).andExpect(status().isBadRequest());
        create(admin, vehicle(account("DRIVER", "INACTIVE", true), plate + "Z"), true).andExpect(status().isBadRequest());
        body.put("categoryId", UUID.randomUUID());
        create(admin, body, true).andExpect(status().isBadRequest());
        body.put("categoryId", sedan());
        body.put("passengerCapacity", 5);
        create(admin, body, true).andExpect(status().isBadRequest());
        body.put("passengerCapacity", 4);
        body.put("luggageCapacity", -1);
        create(admin, body, true).andExpect(status().isBadRequest());
        create(admin, vehicle(driver, plate), false).andExpect(status().isBadRequest());
        create(bearer("CUSTOMER"), vehicle(driver, plate), true).andExpect(status().isForbidden());
    }

    @Test
    void concurrentlyRegistersOnlyOneActiveVehicleForTheDriver() throws Exception {
        String admin = bearer("ADMIN");
        UUID driver = account("DRIVER", "ACTIVE", true);
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var one = executor.submit(() -> create(admin, vehicle(driver, UUID.randomUUID().toString()), true).andReturn().getResponse().getStatus());
            var two = executor.submit(() -> create(admin, vehicle(driver, UUID.randomUUID().toString()), true).andReturn().getResponse().getStatus());
            assertEquals(List.of(201, 409), java.util.stream.Stream.of(one.get(), two.get()).sorted().toList());
        }
        assertEquals(1, db.queryForObject("SELECT count(*) FROM vehicle WHERE driver_id=? AND status='ACTIVE'", Integer.class, driver));
    }

    @Test
    void listsDetailsAndRoadtaxOnlyForAdministrators() throws Exception {
        String admin = bearer("ADMIN");
        String customer = bearer("CUSTOMER");
        String plate = "VIEW" + UUID.randomUUID().toString().substring(0, 8);
        var response = create(admin, vehicle(account("DRIVER", "ACTIVE", true), plate), true)
                .andExpect(status().isCreated()).andReturn();
        String id = json.readTree(response.getResponse().getContentAsByteArray()).get("id").asText();
        mvc.perform(get("/api/vehicles").param("search", plate).param("categoryId", sedan().toString())
                .param("roadtaxValid", "true").param("status", "ACTIVE").param("size", "1").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.items[0].id").value(id));
        mvc.perform(get("/api/vehicles").param("search", "Test Driver").param("size", "1").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1));
        String vehicle = "/api/vehicles/" + id;
        mvc.perform(get(vehicle).header("Authorization", admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.driver.fullName").value("Test Driver"))
                .andExpect(jsonPath("$.driver.icNumber").doesNotExist()).andExpect(jsonPath("$.roadtaxImageKey").doesNotExist());
        mvc.perform(get(vehicle + "/documents/roadtax?download=true").header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(content().contentType("image/png"));
        mvc.perform(get(vehicle).header("Authorization", customer)).andExpect(status().isForbidden());
        mvc.perform(get(vehicle + "/documents/roadtax").header("Authorization", customer)).andExpect(status().isForbidden());
    }

    @Test
    void updatesVehicleAndSafelyReplacesRoadtax() throws Exception {
        String admin = bearer("ADMIN");
        UUID id = createId(admin, account("DRIVER", "ACTIVE", true), randomPlate());
        String duplicatePlate = randomPlate();
        createId(admin, account("DRIVER", "ACTIVE", true), duplicatePlate);
        String old = roadtaxKey(id);
        change(admin, id, Map.of("registrationNumber", duplicatePlate)).andExpect(status().isConflict());
        change(admin, id, Map.of("passengerCapacity", 5)).andExpect(status().isBadRequest());
        var conflict = multipart(org.springframework.http.HttpMethod.PATCH, "/api/vehicles/" + id)
                .file(part(Map.of("registrationNumber", duplicatePlate))).file(Phase3IntegrationTest.image("roadtaxImage"));
        long before = filesCount();
        mvc.perform(conflict.header("Authorization", admin)).andExpect(status().isConflict());
        assertEquals(before, filesCount());
        assertEquals(old, roadtaxKey(id));
        mvc.perform(multipart(org.springframework.http.HttpMethod.PATCH, "/api/vehicles/" + id)
                .file(part(Map.of("brand", "Updated", "roadtaxExpiryDate", "2099-02-01")))
                .file(Phase3IntegrationTest.image("roadtaxImage")).header("Authorization", admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.brand").value("Updated"));
        assertNotEquals(old, roadtaxKey(id));
        assertFalse(java.nio.file.Files.exists(java.nio.file.Path.of(filesRoot, old)));
        assertTrue(java.nio.file.Files.exists(java.nio.file.Path.of(filesRoot, roadtaxKey(id))));
    }

    @Test
    void rejectsChangesThatInvalidateExistingReservations() throws Exception {
        String admin = bearer("ADMIN");
        UUID driver = account("DRIVER", "ACTIVE", true);
        UUID vehicle = createId(admin, driver, randomPlate());
        UUID booking = booking();
        db.update("""
                INSERT INTO assignment(booking_id,driver_id,vehicle_id,reserved_from,reserved_until,status)
                VALUES (?,?,?,'2098-01-01T00:00Z','2098-01-01T01:00Z','HELD')
                """, booking, driver, vehicle);
        change(admin, vehicle, Map.of("status", "MAINTENANCE")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("This vehicle change conflicts with a HELD or CONFIRMED reservation"));
        change(admin, vehicle, Map.of("passengerCapacity", 3)).andExpect(status().isConflict());
        change(admin, vehicle, Map.of("luggageCapacity", 3)).andExpect(status().isConflict());
        change(admin, vehicle, Map.of("roadtaxExpiryDate", "2097-01-01")).andExpect(status().isConflict());
        change(admin, vehicle, Map.of("driverId", account("DRIVER", "ACTIVE", true))).andExpect(status().isConflict());
        UUID mpv = db.queryForObject("SELECT id FROM vehicle_category WHERE name='MPV'", UUID.class);
        change(admin, vehicle, Map.of("categoryId", mpv)).andExpect(status().isConflict());
        change(admin, vehicle, Map.of("luggageCapacity", 4, "brand", "Still fits")).andExpect(status().isOk());
        db.update("""
                UPDATE assignment SET status='CONFIRMED', assigned_by=(SELECT id FROM account WHERE role='ADMIN' LIMIT 1),
                assigned_at=now() WHERE booking_id=?
                """, booking);
        change(admin, vehicle, Map.of("status", "INACTIVE")).andExpect(status().isConflict());
        assertEquals("CONFIRMED", db.queryForObject("SELECT status FROM assignment WHERE booking_id=?", String.class, booking));
        assertEquals("ACTIVE", db.queryForObject("SELECT status FROM vehicle WHERE id=?", String.class, vehicle));
    }

    private UUID booking() {
        UUID customer = account("CUSTOMER", "ACTIVE", false);
        db.update("INSERT INTO customer(account_id,customer_type) VALUES (?,'INDIVIDUAL')", customer);
        return db.queryForObject("""
                INSERT INTO booking(reference,customer_id,category_id,pickup_address,pickup_lat,pickup_lng,
                    dropoff_address,dropoff_lat,dropoff_lng,pickup_at,estimated_end_at,buffer_minutes,
                    passengers,luggage_small,luggage_medium,distance_km,rate_snapshot,extra_hour_rate_snapshot,estimated_fare)
                VALUES (?,?,?,'Start',1,1,'End',2,2,'2098-01-01T00:00Z','2098-01-01T01:00Z',0,4,2,1,10,2.33,60,23.30)
                RETURNING id
                """, UUID.class, randomPlate(), customer, sedan());
    }

    @Test
    void configuresOnlyFuturePricingAndPreservesCategoryLimits() throws Exception {
        String admin = bearer("ADMIN");
        String customer = bearer("CUSTOMER");
        String categories = "/api/vehicle-categories";
        UUID category = sedan();
        UUID historical = booking();
        String pricing = categories + "/" + category + "/pricing";
        mvc.perform(get(categories).header("Authorization", admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(5)).andExpect(jsonPath("$[0].name").value("Sedan"))
                .andExpect(jsonPath("$[0].ratePerKm").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$[0].extraMinuteRate").value(1));
        mvc.perform(get(categories).header("Authorization", customer)).andExpect(status().isForbidden());
        mvc.perform(put(pricing).header("Authorization", customer).contentType("application/json")
                .content("{\"ratePerKm\":3.45}")).andExpect(status().isForbidden());
        for (String invalid : List.of("0", "-1", "0.001", "\"NaN\"")) {
            mvc.perform(put(pricing).header("Authorization", admin).contentType("application/json")
                    .content("{\"ratePerKm\":" + invalid + "}")).andExpect(status().isBadRequest());
        }
        try {
            mvc.perform(put(pricing).header("Authorization", admin).contentType("application/json")
                    .content("{\"ratePerKm\":3.45}")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.ratePerKm").value(3.45)).andExpect(jsonPath("$.maxPassengers").value(4));
            assertEquals("3.45", db.queryForObject("SELECT CAST(rate_per_km AS text) FROM vehicle_category WHERE id=?", String.class, category));
            assertEquals(List.of(4, 5, 8, 11, 15), db.queryForList(
                    "SELECT max_passengers FROM vehicle_category ORDER BY max_passengers", Integer.class));
            assertEquals("2.33|60.00|23.30", db.queryForObject("""
                    SELECT rate_snapshot || '|' || extra_hour_rate_snapshot || '|' || estimated_fare FROM booking WHERE id=?
                    """, String.class, historical));
        } finally {
            db.update("UPDATE vehicle_category SET rate_per_km=NULL WHERE id=?", category);
        }
    }

    private UUID createId(String admin, UUID driver, String plate) throws Exception {
        var response = create(admin, vehicle(driver, plate), true).andExpect(status().isCreated()).andReturn();
        return UUID.fromString(json.readTree(response.getResponse().getContentAsByteArray()).get("id").asText());
    }

    private ResultActions change(String jwt, UUID id, Map<String, ?> changes) throws Exception {
        return mvc.perform(patch("/api/vehicles/" + id).header("Authorization", jwt).contentType("application/json")
                .content(json.writeValueAsBytes(changes)));
    }

    private String roadtaxKey(UUID id) {
        return db.queryForObject("SELECT roadtax_image_url FROM vehicle WHERE id=?", String.class, id);
    }

    private long filesCount() throws Exception {
        try (var paths = java.nio.file.Files.list(java.nio.file.Path.of(filesRoot))) {
            return paths.count();
        }
    }

    private static String randomPlate() {
        return UUID.randomUUID().toString();
    }

    private Map<String, Object> vehicle(UUID driver, String plate) {
        return new HashMap<>(Map.of("driverId", driver, "categoryId", sedan(), "registrationNumber", plate,
                "brand", "StageFour", "model", "Test", "passengerCapacity", 4, "luggageCapacity", 5,
                "roadtaxExpiryDate", "2099-01-01", "status", "ACTIVE"));
    }

    private ResultActions create(String jwt, Map<String, Object> body, boolean withFile) throws Exception {
        var request = multipart("/api/vehicles").file(part(body));
        if (withFile) request.file(Phase3IntegrationTest.image("roadtaxImage"));
        return mvc.perform(request.header("Authorization", jwt));
    }

    private MockMultipartFile part(Object body) throws Exception {
        return new MockMultipartFile("vehicle", "", "application/json", json.writeValueAsBytes(body));
    }

    private UUID sedan() {
        return db.queryForObject("SELECT id FROM vehicle_category WHERE name='Sedan'", UUID.class);
    }

    private UUID account(String role, String status, boolean profile) {
        UUID id = UUID.randomUUID();
        db.update("INSERT INTO account(id,email,password_hash,full_name,role,status) VALUES (?,?,?,'Test Driver',?,?)",
                id, id + "@example.test", encoder.encode(PASSWORD), role, status);
        if (profile) db.update("""
                INSERT INTO driver(account_id,ic_number,ic_image_url,licence_number,licence_image_url,licence_expiry_date)
                VALUES (?,?,'fixture.png','L','fixture.png','2099-01-01')
                """, id, id.toString().substring(0, 25));
        return id;
    }

    private String bearer(String role) throws Exception {
        UUID id = account(role, "ACTIVE", false);
        var response = mvc.perform(post("/api/auth/login").contentType("application/json")
                .content(json.writeValueAsBytes(Map.of("email", id + "@example.test", "password", PASSWORD))))
                .andExpect(status().isOk()).andReturn();
        return "Bearer " + json.readTree(response.getResponse().getContentAsByteArray()).get("accessToken").asText();
    }
}
