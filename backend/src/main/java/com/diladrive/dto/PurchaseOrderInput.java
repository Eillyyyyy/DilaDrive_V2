package com.diladrive.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import jakarta.validation.constraints.*;

public record PurchaseOrderInput(@NotBlank @Size(max = 120) String reference, @NotNull LocalDate date,
                                 @NotNull @DecimalMin("0") @Digits(integer = 10, fraction = 2) BigDecimal amount,
                                 UUID quotationId, @Size(max = 2000) String remarks) {}
