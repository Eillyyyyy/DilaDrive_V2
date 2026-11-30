package com.diladrive.dto;

import java.math.BigDecimal;
import java.time.Instant;
import jakarta.validation.constraints.*;

public record ReceiptInput(@NotNull @DecimalMin("0") @Digits(integer = 10, fraction = 2) BigDecimal amountReceived,
                           @NotBlank @Size(max = 80) String paymentMethod, @NotNull Instant paymentDate,
                           @Size(max = 120) String paymentReference, @Size(max = 2000) String remarks) {}
