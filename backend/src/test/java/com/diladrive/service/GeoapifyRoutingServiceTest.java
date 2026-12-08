package com.diladrive.service;

import com.diladrive.exception.ServiceProblem;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class GeoapifyRoutingServiceTest {
    private static final String FIXTURE_KEY = "synthetic-test-credential";
    private static final RoutingService.Coordinates PICKUP = point("3.13", "101.68");
    private static final RoutingService.Coordinates DROPOFF = point("2.75", "101.71");
    private static final String ROAD = """
            {"features":[{"properties":{"distance":43123.4,"distance_units":"meters","time":2401.25},
            "geometry":{"type":"MultiLineString","coordinates":[[[101.68,3.13],[101.70,2.90]],[[101.70,2.90],[101.71,2.75]]]}}]}
            """;
    private static final String PLACE = """
            {"features":[{"properties":{"country_code":"my","formatted":"Synthetic address, Malaysia","distance":20},
            "geometry":{"type":"Point","coordinates":[101.68,3.13]}}]}
            """;

    private final AtomicInteger requests = new AtomicInteger();
    private final AtomicInteger status = new AtomicInteger(200);
    private final AtomicReference<String> payload = new AtomicReference<>(ROAD);
    private final AtomicReference<String> target = new AtomicReference<>();
    private final AtomicReference<Instant> now = new AtomicReference<>(Instant.parse("2035-01-01T00:00:00Z"));
    private HttpServer server;

    @BeforeEach
    void startFixture() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            requests.incrementAndGet();
            target.set(URLDecoder.decode(exchange.getRequestURI().toString(), StandardCharsets.UTF_8));
            byte[] body = payload.get().getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status.get(), body.length);
            try (var out = exchange.getResponseBody()) { out.write(body); }
        });
        server.start();
    }

    @AfterEach
    void stopFixture() { server.stop(0); }

    private GeoapifyRoutingService service(String key) {
        return service(key, "2.70,101.68,2.80,101.75");
    }

    private GeoapifyRoutingService service(String key, String zones) {
        Clock clock = new Clock() {
            @Override public ZoneId getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(ZoneId zone) { return Clock.fixed(instant(), zone); }
            @Override public Instant instant() { return now.get(); }
        };
        return new GeoapifyRoutingService(key, "http://127.0.0.1:" + server.getAddress().getPort(),
                zones, new ObjectMapper(), clock);
    }

    @Test
    void missingZonesNeverClassifyARouteAndMalformedZonesFailConfiguration() {
        assertFalse(service(FIXTURE_KEY, "").route(PICKUP, DROPOFF).airportRelated());
        assertThrows(IllegalArgumentException.class, () -> service(FIXTURE_KEY, "101,2,102,3"));
        assertThrows(IllegalArgumentException.class, () -> service(FIXTURE_KEY, ";;;"));
    }

    @Test
    void classifiesOnlyApprovedTerminalEndpointsInEitherDirection() {
        var service = service(FIXTURE_KEY, """
                2.7500745,101.7019752,2.7559272,101.7089408;
                2.7416835,101.685183,2.7439603,101.6875649;
                3.131961,101.5520139,3.1340108,101.5545029
                """);
        for (var terminal : java.util.List.of(point("2.753009", "101.705570"),
                point("2.742851", "101.686418"), point("3.1329736", "101.5537714"))) {
            now.set(now.get().plusSeconds(1));
            assertTrue(service.route(PICKUP, terminal).airportRelated());
            now.set(now.get().plusSeconds(1));
            assertTrue(service.route(terminal, PICKUP).airportRelated());
        }
        // A route may pass through an airport zone with both endpoints outside it.
        payload.set(ROAD.replace("[101.70,2.90]", "[101.705570,2.753009]"));
        for (var excluded : java.util.List.of(
                point("2.74274", "101.69127"), // Tune Hotel KLIA2
                point("2.7474325", "101.7128047"), // KLIA satellite
                point("3.134569", "101.545374"), // Generic airport lookup west of Skypark
                point("3.154528", "101.529167"), // Kampung Melayu Subang
                point("3.12313", "101.56036"), // Jalan Lapangan Terbang Subang
                DROPOFF)) {
            now.set(now.get().plusSeconds(1));
            assertFalse(service.route(PICKUP, excluded).airportRelated());
        }
    }

    @Test
    void convertsMetricUnitsAndGeoJsonCoordinateOrderAndReusesIdenticalLegs() {
        var service = service(FIXTURE_KEY);
        var route = service.route(PICKUP, DROPOFF);
        assertEquals(new BigDecimal("43.1234"), route.distanceKm());
        assertEquals(Duration.ofMillis(2401250), route.duration());
        assertTrue(route.airportRelated());
        assertEquals(2, route.geometry().size());
        assertEquals(0, route.geometry().getFirst().getFirst().latitude().compareTo(PICKUP.latitude()));
        assertEquals(0, route.geometry().getFirst().getFirst().longitude().compareTo(PICKUP.longitude()));
        assertTrue(target.get().contains("waypoints=3.13,101.68|2.75,101.71"));
        assertTrue(target.get().contains("mode=drive"));
        assertEquals(route, service.route(point("3.1300", "101.6800"), DROPOFF));
        assertEquals(1, requests.get());
    }

    @Test
    void usesMalaysiaFilterAndRoutesLookupCallsToTheirContract() {
        payload.set(PLACE);
        var service = service(FIXTURE_KEY);
        assertEquals("Synthetic address, Malaysia", service.search("KL Sentral", true).getFirst().address());
        assertTrue(target.get().startsWith("/v1/geocode/autocomplete?"));
        assertTrue(target.get().contains("filter=countrycode:my"));
        now.set(now.get().plusSeconds(1));
        assertEquals(1, service.search("KL Sentral", false).size());
        assertTrue(target.get().startsWith("/v1/geocode/search?"));
        now.set(now.get().plusSeconds(1));
        assertEquals(0, service.reverse(PICKUP).latitude().compareTo(PICKUP.latitude()));
        assertTrue(target.get().startsWith("/v1/geocode/reverse?"));
        assertEquals(3, requests.get());
    }

    @Test
    void handlesMissingKeyQuotaAndInvalidCoordinatesWithoutMakingFurtherRequests() {
        var missing = assertThrows(ServiceProblem.class, () -> service("").route(PICKUP, DROPOFF));
        assertEquals(ServiceProblem.Kind.UNAVAILABLE, missing.kind());
        var service = service(FIXTURE_KEY);
        assertThrows(ServiceProblem.class, () -> service.route(point("91", "101"), DROPOFF));
        assertEquals(0, requests.get());
        status.set(429);
        payload.set("{\"error\":\"" + FIXTURE_KEY + "\"}");
        var limited = assertThrows(ServiceProblem.class, () -> service.route(PICKUP, DROPOFF));
        assertFalse(limited.getMessage().contains(FIXTURE_KEY));
        now.set(now.get().plusSeconds(1));
        assertThrows(ServiceProblem.class, () -> service.search("KL Sentral", true));
        assertEquals(1, requests.get());
    }

    @Test
    void rejectsEmptyAndMalformedProviderRoutesAndSanitizesCredentialErrors() {
        var service = service(FIXTURE_KEY);
        payload.set("{\"features\":[]}");
        assertEquals(ServiceProblem.Kind.INVALID,
                assertThrows(ServiceProblem.class, () -> service.route(PICKUP, DROPOFF)).kind());
        now.set(now.get().plusSeconds(1));
        payload.set(ROAD.replace("2401.25", "0"));
        assertEquals(ServiceProblem.Kind.UNAVAILABLE,
                assertThrows(ServiceProblem.class, () -> service.route(DROPOFF, PICKUP)).kind());
        status.set(403);
        now.set(now.get().plusSeconds(1));
        assertEquals("Map service credentials were rejected",
                assertThrows(ServiceProblem.class, () -> service.search("KL Sentral", true)).getMessage());
    }

    private static RoutingService.Coordinates point(String latitude, String longitude) {
        return new RoutingService.Coordinates(new BigDecimal(latitude), new BigDecimal(longitude));
    }
}
