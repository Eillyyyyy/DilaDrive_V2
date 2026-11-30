package com.diladrive.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

import com.diladrive.exception.ServiceProblem;
import com.diladrive.model.Booking;
import java.time.temporal.ChronoUnit;
import static com.diladrive.exception.ServiceProblem.Kind.INVALID;

public record BookingPlan(Instant pickup, Instant end, Instant until, int bufferMinutes, BigDecimal distance,
                          int passengers, long luggagePoints) {
    public static final ZoneId ZONE = ZoneId.of("Asia/Kuala_Lumpur");

    public LocalDate serviceEndDate() {
        return end.atZone(ZONE).toLocalDate();
    }

    public static BookingPlan persisted(Booking booking) {
        return new BookingPlan(booking.getPickupAt(), booking.getEstimatedEndAt(),
                booking.getEstimatedEndAt().plus(booking.getBufferMinutes(), ChronoUnit.MINUTES),
                booking.getBufferMinutes(), booking.getDistanceKm(), booking.getPassengers(),
                booking.getLuggageSmall() + 2L * booking.getLuggageMedium() + 3L * booking.getLuggageLarge());
    }

    public BigDecimal fare(BigDecimal rate) {
        BigDecimal fare = distance.multiply(rate).setScale(2, RoundingMode.HALF_UP);
        if (fare.precision() > 12) throw new ServiceProblem(INVALID, "Estimated fare exceeds the supported range");
        return fare;
    }
}
