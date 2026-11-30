package com.diladrive.dto;

import java.math.BigDecimal;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

public record PricingInput(@NotNull @DecimalMin("0.01") @Digits(integer = 10, fraction = 2) BigDecimal ratePerKm) {}
