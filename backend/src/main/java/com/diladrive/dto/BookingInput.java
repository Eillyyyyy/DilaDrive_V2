package com.diladrive.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

public record BookingInput(@NotNull @Valid Location pickup, @NotNull @Valid Location dropoff,
                           @NotNull LocalDateTime pickupAt, @Positive int passengers,
                           @NotNull @Valid Luggage luggage, UUID categoryId, String specialRequest,
                           @Valid Flight flight, boolean quotationRequired, boolean purchaseOrderRequired,
                           @PositiveOrZero @Digits(integer=10, fraction=2) BigDecimal acceptedFare) {
    public record Location(@NotBlank String address,
                           @NotNull @DecimalMin("-90") @DecimalMax("90") @Digits(integer=3,fraction=6) BigDecimal latitude,
                           @NotNull @DecimalMin("-180") @DecimalMax("180") @Digits(integer=3,fraction=6) BigDecimal longitude) {}
    public record Luggage(@NotNull @PositiveOrZero Integer small, @NotNull @PositiveOrZero Integer medium,
                          @NotNull @PositiveOrZero Integer large) {
        public long points() { return small + 2L * medium + 3L * large; }
    }
    public record Flight(@NotBlank String number, @NotNull LocalDateTime at) {}

    public record Update(@NotNull @Valid BookingInput booking, @Valid Acceptance acceptance) {}

    public record Acceptance(@NotNull UUID categoryId,
                             @NotNull @PositiveOrZero @Digits(integer=10,fraction=2) BigDecimal estimatedFare) {}
}
