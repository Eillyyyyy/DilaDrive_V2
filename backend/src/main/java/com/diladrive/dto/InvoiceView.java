package com.diladrive.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import com.fasterxml.jackson.databind.JsonNode;

public record InvoiceView(UUID id, UUID tripId, UUID bookingId, String number, BigDecimal amount,
                          Instant issuedAt, JsonNode snapshot) {}
