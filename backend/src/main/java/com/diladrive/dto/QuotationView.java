package com.diladrive.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import com.diladrive.model.Quotation.Status;
import com.fasterxml.jackson.databind.JsonNode;

public record QuotationView(UUID id, UUID bookingId, String number, int revision, Status status,
                           BigDecimal amount, Instant validUntil, String terms, Instant issuedAt,
                           Instant respondedAt, String rejectionReason, JsonNode snapshot) {}
