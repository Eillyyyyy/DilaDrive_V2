package com.diladrive.controller;

import com.diladrive.dto.BookingInput;
import com.diladrive.service.BookingEligibility;
import com.diladrive.service.GeoapifyRoutingService;
import com.diladrive.service.RoutingService.Coordinates;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/locations")
class LocationController {
    private final GeoapifyRoutingService geo;
    private final BookingEligibility eligibility;

    LocationController(GeoapifyRoutingService geo, BookingEligibility eligibility) {
        this.geo = geo;
        this.eligibility = eligibility;
    }

    @GetMapping("/autocomplete")
    List<BookingInput.Location> autocomplete(@AuthenticationPrincipal UUID actor, @RequestParam String text) {
        eligibility.require(actor, false);
        return geo.search(text, true);
    }

    @GetMapping("/geocode")
    List<BookingInput.Location> geocode(@AuthenticationPrincipal UUID actor, @RequestParam String text) {
        eligibility.require(actor, false);
        return geo.search(text, false);
    }

    @PostMapping("/reverse")
    BookingInput.Location reverse(@AuthenticationPrincipal UUID actor, @Valid @RequestBody Point point) {
        eligibility.require(actor, false);
        return geo.reverse(point.coordinates());
    }

    @PostMapping("/route")
    RoutePreview preview(@AuthenticationPrincipal UUID actor, @Valid @RequestBody Endpoints endpoints) {
        eligibility.require(actor, false);
        var result = geo.route(endpoints.pickup().coordinates(), endpoints.dropoff().coordinates());
        return new RoutePreview(result.distanceKm(), result.duration().toMillis(), result.airportRelated(), result.geometry());
    }

    record Point(
            @NotNull @DecimalMin("-90") @DecimalMax("90") @Digits(integer=3, fraction=6) BigDecimal latitude,
            @NotNull @DecimalMin("-180") @DecimalMax("180") @Digits(integer=3, fraction=6) BigDecimal longitude) {
        Coordinates coordinates() { return new Coordinates(latitude, longitude); }
    }
    record Endpoints(@Valid @NotNull Point pickup, @Valid @NotNull Point dropoff) {}
    record RoutePreview(BigDecimal distanceKm, long durationMillis, boolean airportRelated, List<List<Coordinates>> geometry) {}
}
