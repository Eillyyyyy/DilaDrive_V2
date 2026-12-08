package com.diladrive.service;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;

public interface RoutingService {
    Route route(Coordinates pickup, Coordinates dropoff);

    record Coordinates(BigDecimal latitude, BigDecimal longitude) {}
    // The provider must classify airport endpoints using trusted location data.
    record Route(BigDecimal distanceKm, Duration duration, boolean airportRelated,
                 List<List<Coordinates>> geometry) {
        public Route(BigDecimal distanceKm, Duration duration, boolean airportRelated) {
            this(distanceKm, duration, airportRelated, List.of());
        }
    }
}
