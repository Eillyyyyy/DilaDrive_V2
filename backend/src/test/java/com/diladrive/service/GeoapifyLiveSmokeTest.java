package com.diladrive.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

import java.time.Clock;
import java.util.HashMap;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named = "GEOAPIFY_RUN_LIVE", matches = "true")
class GeoapifyLiveSmokeTest {
    @Test
    void samplesSixMalaysiaRoutesWithRealProviderResponses() throws InterruptedException {
        String key = System.getenv("GEOAPIFY_API_KEY");
        assertTrue(key != null && !key.isBlank(), "Configure the backend Geoapify key locally");
        String base = System.getenv().getOrDefault("GEOAPIFY_BASE_URL", "https://api.geoapify.com");
        String zones = System.getenv().getOrDefault("GEOAPIFY_AIRPORT_ZONES", "");
        var api = new GeoapifyRoutingService(key, base, zones, new ObjectMapper(), Clock.systemUTC());
        var coordinates = new HashMap<String, RoutingService.Coordinates>();
        var pairs = List.of(
                List.of("KL Sentral, Kuala Lumpur", "KLIA Terminal 1 Main Building, Sepang"),
                List.of("KLIA Terminal 1 Main Building, Sepang", "Putrajaya"),
                List.of("Shah Alam, Selangor", "Skypark Terminal, Sultan Abdul Aziz Shah Airport, Subang"),
                List.of("Petaling Jaya, Selangor", "Kuala Lumpur"),
                List.of("Seri Kembangan, Selangor", "KLIA Terminal 1 Main Building, Sepang"),
                List.of("KL Sentral, Kuala Lumpur", "KLIA Terminal 2, Sepang"));
        assertFalse(api.search("KL Sentral", true).isEmpty(), "Expected autocomplete results for KL Sentral");
        for (var pair : pairs) {
            for (String address : pair) {
                if (coordinates.containsKey(address)) continue;
                Thread.sleep(300);
                var places = api.search(address, false);
                assertFalse(places.isEmpty(), () -> "No geocode for " + address);
                var place = places.getFirst();
                coordinates.put(address, new RoutingService.Coordinates(place.latitude(), place.longitude()));
                System.out.printf("Geocode %s | %s | lat=%s lon=%s%n", address, place.address(),
                        place.latitude(), place.longitude());
            }
            Thread.sleep(300);
            var result = api.route(coordinates.get(pair.get(0)), coordinates.get(pair.get(1)));
            assertTrue(result.distanceKm().signum() > 0);
            assertFalse(result.duration().isZero());
            assertFalse(result.geometry().isEmpty());
            boolean expectedAirport = pair.stream().anyMatch(name -> name.contains("KLIA") || name.contains("Skypark"));
            if (!zones.isBlank()) assertEquals(expectedAirport, result.airportRelated(), pair.toString());
            System.out.printf("Route %s to %s | %s km | %s seconds | %d points | airport=%s%n",
                    pair.get(0), pair.get(1), result.distanceKm(), result.duration().toSeconds(),
                    result.geometry().stream().mapToInt(List::size).sum(), result.airportRelated());
        }
    }
}
