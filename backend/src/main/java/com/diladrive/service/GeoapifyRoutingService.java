package com.diladrive.service;

import com.diladrive.dto.BookingInput;
import com.diladrive.exception.ServiceProblem;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static com.diladrive.exception.ServiceProblem.Kind.*;

public class GeoapifyRoutingService implements RoutingService {
    private static final Logger LOG = LoggerFactory.getLogger(GeoapifyRoutingService.class);
    private static final int DAILY_BUDGET = 1600;
    private static final int ROUTE_RESERVATION = 10;
    private static final int CACHE_SIZE = 256;
    private static final Duration CACHE_AGE = Duration.ofMinutes(3);
    private static final Duration SPACING = Duration.ofMillis(250);

    private final String key;
    private final String base;
    private final ObjectMapper json;
    private final Clock clock;
    private final List<AirportZone> airportZones;
    private final HttpClient client = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(2))
            .followRedirects(HttpClient.Redirect.NEVER).build();
    private final LinkedHashMap<String, Cached> cache = new LinkedHashMap<>(32, 0.75f, true);
    private LocalDate usageDay;
    private int reserved;
    private Instant nextRequest = Instant.MIN;
    private Instant providerCooldown = Instant.MIN;

    public GeoapifyRoutingService(String key, String base, String airportZones, ObjectMapper json, Clock clock) {
        this.key = key.strip();
        var uri = URI.create(base.strip());
        boolean localTest = "http".equals(uri.getScheme()) && "127.0.0.1".equals(uri.getHost());
        if (uri.getHost() == null || !("https".equals(uri.getScheme()) || localTest)
                || uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null
                || !(uri.getPath().isEmpty() || "/".equals(uri.getPath()))) {
            throw new IllegalArgumentException("GEOAPIFY_BASE_URL must be an HTTPS origin");
        }
        this.base = uri.toString().replaceFirst("/$", "");
        this.json = json;
        this.clock = clock;
        this.airportZones = zones(airportZones);
        LOG.info("Geoapify configured: {}; airport zones configured: {}; valid zones: {}",
                this.key.isEmpty() ? "no" : "yes", this.airportZones.isEmpty() ? "no" : "yes",
                this.airportZones.size());
    }

    @Override
    public Route route(Coordinates pickup, Coordinates dropoff) {
        validate(pickup);
        validate(dropoff);
        if (wire(pickup).equals(wire(dropoff))) {
            throw new ServiceProblem(INVALID, "Pickup and drop-off must differ");
        }
        var features = request("/v1/routing", Map.of("waypoints", wire(pickup) + "|" + wire(dropoff),
                "mode", "drive", "units", "metric", "format", "geojson"), ROUTE_RESERVATION).path("features");
        if (!features.isArray() || features.isEmpty()) {
            throw new ServiceProblem(INVALID, "No road route is available between these locations");
        }
        var feature = features.get(0);
        var properties = feature.path("properties");
        var distance = properties.path("distance");
        var time = properties.path("time");
        if (!distance.isNumber() || !time.isNumber() || distance.decimalValue().signum() <= 0
                || time.decimalValue().signum() <= 0 || time.asDouble() > 7 * 86400
                || distance.asDouble() >= 5_000_000
                || !"meters".equalsIgnoreCase(properties.path("distance_units").asText("meters"))) {
            throw unavailable();
        }
        var shape = feature.path("geometry");
        var coordinates = shape.path("coordinates");
        List<List<Coordinates>> geometry = switch (shape.path("type").asText()) {
            case "LineString" -> List.of(line(coordinates));
            case "MultiLineString" -> {
                if (!coordinates.isArray() || coordinates.isEmpty() || coordinates.size() > 32) throw unavailable();
                var segments = new ArrayList<List<Coordinates>>();
                coordinates.forEach(segment -> segments.add(line(segment)));
                yield List.copyOf(segments);
            }
            default -> throw unavailable();
        };
        var km = distance.decimalValue().movePointLeft(3);
        long millis = time.decimalValue().movePointRight(3).setScale(0, RoundingMode.CEILING).longValueExact();
        boolean airport = airportZones.stream().anyMatch(zone -> zone.contains(pickup) || zone.contains(dropoff));
        return new Route(km, Duration.ofMillis(millis), airport, geometry);
    }

    public List<BookingInput.Location> search(String text, boolean autocomplete) {
        String query = text == null ? "" : text.strip();
        if (query.length() < 3 || query.length() > 160 || query.chars().anyMatch(Character::isISOControl)) {
            throw new ServiceProblem(INVALID, "Enter an address with 3 to 160 characters");
        }
        return locations(request(autocomplete ? "/v1/geocode/autocomplete" : "/v1/geocode/search",
                Map.of("text", query, "filter", "countrycode:my", "lang", "en", "limit", "5"), 1), false);
    }

    public BookingInput.Location reverse(Coordinates point) {
        validate(point);
        return locations(request("/v1/geocode/reverse", Map.of("lat", decimal(point.latitude()),
                "lon", decimal(point.longitude()), "lang", "en", "limit", "1"), 1), true)
                .stream().findFirst().orElseThrow(() -> new ServiceProblem(MISSING, "No Malaysian address was found at this pin"));
    }

    private static List<BookingInput.Location> locations(JsonNode body, boolean reverse) {
        var features = body.path("features");
        if (!features.isArray()) throw unavailable();
        var matches = new ArrayList<BookingInput.Location>();
        for (var feature : features) {
            var props = feature.path("properties");
            String address = props.path("formatted").asText("").strip();
            if (!"my".equalsIgnoreCase(props.path("country_code").asText()) || address.isEmpty()
                    || address.length() > 500 || address.chars().anyMatch(Character::isISOControl)) continue;
            if (reverse && props.path("distance").asDouble(Double.POSITIVE_INFINITY) > 250) continue;
            var point = point(feature.path("geometry").path("coordinates"));
            matches.add(new BookingInput.Location(address, point.latitude(), point.longitude()));
            if (matches.size() == 5) break;
        }
        return List.copyOf(matches);
    }

    private static List<Coordinates> line(JsonNode points) {
        if (!points.isArray() || points.size() < 2 || points.size() > 30_000) throw unavailable();
        var result = new ArrayList<Coordinates>(points.size());
        points.forEach(value -> result.add(point(value)));
        return List.copyOf(result);
    }

    private static Coordinates point(JsonNode coordinates) {
        if (!coordinates.isArray() || coordinates.size() < 2 || !coordinates.get(0).isNumber()
                || !coordinates.get(1).isNumber()) throw unavailable();
        var result = new Coordinates(coordinates.get(1).decimalValue().setScale(6, RoundingMode.HALF_UP),
                coordinates.get(0).decimalValue().setScale(6, RoundingMode.HALF_UP));
        if (!valid(result)) throw unavailable();
        return result;
    }

    private synchronized JsonNode request(String path, Map<String, String> query, int credits) {
        if (key.isBlank()) throw new ServiceProblem(UNAVAILABLE, "Map services are not configured");
        String params = query.entrySet().stream().sorted(Map.Entry.comparingByKey())
                .map(entry -> entry.getKey() + "=" + encode(entry.getValue())).collect(Collectors.joining("&"));
        String cacheKey = path + "?" + params;
        Instant now = clock.instant();
        var cached = cache.get(cacheKey);
        if (cached != null && now.isBefore(cached.until())) return cached.body();
        if (now.isBefore(providerCooldown)) throw new ServiceProblem(UNAVAILABLE, "Map request limit reached. Try again shortly.");
        if (now.isBefore(nextRequest)) throw new ServiceProblem(UNAVAILABLE, "Map requests are busy. Try again shortly.");

        LocalDate today = now.atOffset(ZoneOffset.UTC).toLocalDate();
        if (!today.equals(usageDay)) {
            usageDay = today;
            reserved = 0;
        }
        if (reserved + credits > DAILY_BUDGET) {
            LOG.warn("Geoapify local daily budget exhausted for {}", today);
            throw new ServiceProblem(UNAVAILABLE, "Today's map request budget has been reached");
        }
        int before = reserved;
        reserved += credits;
        if (before / 100 != reserved / 100) {
            LOG.info("Geoapify local reserved credits: {} on {}", reserved, today);
        }
        nextRequest = now.plus(SPACING);
        try {
            var uri = URI.create(base + cacheKey + "&apiKey=" + encode(key));
            var request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(5)).GET().build();
            var response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            int status = response.statusCode();
            if (status == 401 || status == 403) throw new ServiceProblem(UNAVAILABLE, "Map service credentials were rejected");
            if (status == 429) {
                providerCooldown = clock.instant().plusSeconds(30);
                throw new ServiceProblem(UNAVAILABLE, "Map provider quota or request limit reached. Try again later.");
            }
            if (status == 400 && path.equals("/v1/routing")) {
                throw new ServiceProblem(INVALID, "No road route could be calculated for these locations");
            }
            if (status != 200) throw unavailable();
            var body = json.readTree(response.body());
            if (body == null || !body.path("features").isArray()) throw unavailable();
            if (cache.size() >= CACHE_SIZE) cache.pollFirstEntry();
            cache.put(cacheKey, new Cached(body, clock.instant().plus(CACHE_AGE)));
            return body;
        } catch (java.net.http.HttpTimeoutException failure) {
            throw new ServiceProblem(UNAVAILABLE, "Map service timed out. Try again.");
        } catch (IOException failure) {
            throw unavailable();
        } catch (InterruptedException failure) {
            Thread.currentThread().interrupt();
            throw unavailable();
        }
    }

    private static String encode(String value) { return URLEncoder.encode(value, StandardCharsets.UTF_8); }
    private static String decimal(BigDecimal value) { return value.stripTrailingZeros().toPlainString(); }
    private static String wire(Coordinates point) { return decimal(point.latitude()) + "," + decimal(point.longitude()); }
    private static boolean valid(Coordinates p) {
        return p != null && p.latitude() != null && p.longitude() != null
                && p.latitude().abs().compareTo(BigDecimal.valueOf(90)) <= 0
                && p.longitude().abs().compareTo(BigDecimal.valueOf(180)) <= 0;
    }
    private static void validate(Coordinates point) {
        if (!valid(point)) throw new ServiceProblem(INVALID, "Invalid location coordinates");
    }
    private static ServiceProblem unavailable() {
        return new ServiceProblem(UNAVAILABLE, "Map service is unavailable. Try again later.");
    }

    private static List<AirportZone> zones(String configuration) {
        if (configuration.isBlank()) return List.of();
        var zones = new ArrayList<AirportZone>();
        for (String zone : configuration.split(";", -1)) {
            try {
                var parts = zone.strip().split(",", -1);
                if (parts.length != 4) throw new IllegalArgumentException();
                var min = new Coordinates(new BigDecimal(parts[0].strip()), new BigDecimal(parts[1].strip()));
                var max = new Coordinates(new BigDecimal(parts[2].strip()), new BigDecimal(parts[3].strip()));
                if (!valid(min) || !valid(max) || min.latitude().compareTo(max.latitude()) >= 0
                        || min.longitude().compareTo(max.longitude()) >= 0) throw new IllegalArgumentException();
                zones.add(new AirportZone(min, max));
            } catch (IllegalArgumentException failure) {
                throw new IllegalArgumentException("Invalid GEOAPIFY_AIRPORT_ZONES. Use south,west,north,east bounds separated by semicolons.");
            }
        }
        return List.copyOf(zones);
    }

    private record Cached(JsonNode body, Instant until) {}
    private record AirportZone(Coordinates min, Coordinates max) {
        boolean contains(Coordinates p) {
            return p.latitude().compareTo(min.latitude()) >= 0 && p.latitude().compareTo(max.latitude()) <= 0
                    && p.longitude().compareTo(min.longitude()) >= 0 && p.longitude().compareTo(max.longitude()) <= 0;
        }
    }
}

