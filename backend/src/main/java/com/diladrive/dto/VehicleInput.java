package com.diladrive.dto;

import java.time.LocalDate;
import java.util.UUID;
import com.diladrive.model.Vehicle.Status;
import jakarta.validation.constraints.*;

public final class VehicleInput {
    private VehicleInput() {}

    public record Create(@NotNull UUID driverId, @NotNull UUID categoryId, @NotBlank String registrationNumber,
                         @NotBlank String brand, @NotBlank String model, @NotNull @Positive Integer passengerCapacity,
                         @NotNull @PositiveOrZero Integer luggageCapacity, @NotNull LocalDate roadtaxExpiryDate,
                         @NotNull Status status) {}

    public record Update(UUID driverId, UUID categoryId, String registrationNumber, String brand, String model,
                         @Positive Integer passengerCapacity, @PositiveOrZero Integer luggageCapacity,
                         LocalDate roadtaxExpiryDate, Status status) {}
}
