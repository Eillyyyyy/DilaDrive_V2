package com.diladrive.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record PurchaseOrderView(UUID id, UUID bookingId, UUID quotationId, String reference,
                                LocalDate date, BigDecimal amount, Instant recordedAt, String remarks) {}
