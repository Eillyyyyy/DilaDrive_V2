package com.diladrive.service;

import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertEquals;

class BookingPlanFareTest {
    @Test
    void computesApprovedTemporaryRatesOverFiftyKilometres() {
        assertFare("50.00", "2.00", "100.00");
        assertFare("50.00", "2.50", "125.00");
        assertFare("50.00", "3.50", "175.00");
        assertFare("50.00", "4.50", "225.00");
        assertFare("50.00", "5.50", "275.00");
    }

    @Test
    void roundsDecimalFaresWithoutAMinimum() {
        assertFare("0.01", "2.50", "0.03");
        assertFare("12.34", "3.50", "43.19");
        assertFare("412.67", "5.50", "2269.69");
    }

    private static void assertFare(String distance, String rate, String fare) {
        var pickup = Instant.EPOCH;
        var end = pickup.plusSeconds(3600);
        var plan = new BookingPlan(pickup, end, end, 0, new BigDecimal(distance), 1, 0);
        assertEquals(new BigDecimal(fare), plan.fare(new BigDecimal(rate)));
    }
}
