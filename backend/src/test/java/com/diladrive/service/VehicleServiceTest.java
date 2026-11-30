package com.diladrive.service;

import com.diladrive.exception.ServiceProblem;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class VehicleServiceTest {
    @Test
    void normalizesRegistrationNumbersAndRejectsControlCharacters() {
        assertEquals("VAB123", VehicleService.normalizePlate(" vab 123 "));
        assertThrows(ServiceProblem.class, () -> VehicleService.normalizePlate(" \u0000 "));
    }
}
