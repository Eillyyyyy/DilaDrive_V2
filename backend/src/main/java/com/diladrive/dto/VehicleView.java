package com.diladrive.dto;

import java.time.LocalDate;
import java.util.UUID;
import com.diladrive.model.Vehicle.Status;

public record VehicleView(UUID id, String registrationNumber, String brand, String model, Category category,
                          AssignedDriver driver, int passengerCapacity, int luggageCapacity, LocalDate roadtaxExpiryDate,
                          Status status, String roadtaxDocument) {
    public record Category(UUID id, String name, int maxPassengers) {}
    public record AssignedDriver(UUID id, String fullName) {}
}
