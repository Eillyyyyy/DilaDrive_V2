package com.diladrive.dto;

import com.diladrive.model.Trip.Status;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.DecimalMax;
import java.math.BigDecimal;

public final class TripInput {
    private TripInput() {}
    public record Milestone(@NotNull Status status) {}
    public record Charges(@NotNull @PositiveOrZero @DecimalMax("9999999999.99") BigDecimal tollFee,
                          @NotNull @PositiveOrZero @DecimalMax("9999999999.99") BigDecimal parkingFee,
                          @NotNull @PositiveOrZero Integer extraMinutes) {}
}
