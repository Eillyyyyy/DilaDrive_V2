package com.diladrive.service;

import java.time.Instant;
import com.diladrive.exception.ServiceProblem;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ReassignmentPolicyTest {
    @Test
    void distinguishesTheExactCutoffFromTheEmergencyPeriodAndPickup() {
        var pickup = Instant.parse("2035-01-01T02:00:00Z");
        assertDoesNotThrow(() -> ReassignmentPolicy.validate(pickup.minusSeconds(7200), pickup, false, null));
        assertThrows(ServiceProblem.class, () -> ReassignmentPolicy.validate(pickup.minusSeconds(7199), pickup, false, null));
        assertThrows(ServiceProblem.class, () -> ReassignmentPolicy.validate(pickup.minusSeconds(7199), pickup, true, " "));
        assertDoesNotThrow(() -> ReassignmentPolicy.validate(pickup.minusSeconds(7199), pickup, true, "Vehicle unavailable"));
        assertThrows(ServiceProblem.class, () -> ReassignmentPolicy.validate(pickup, pickup, true, "Vehicle unavailable"));
    }
}
