package com.diladrive.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record ReceiptView(UUID id, UUID invoiceId, UUID bookingId, String number, BigDecimal amountReceived,
                          String paymentMethod, Instant paymentDate, String paymentReference, UUID issuedBy,
                          Instant issuedAt, String remarks) {}
