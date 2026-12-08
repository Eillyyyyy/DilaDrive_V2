package com.diladrive.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import com.fasterxml.jackson.databind.JsonNode;

public final class BusinessDocumentView {
    private BusinessDocumentView() {}

    public enum Type { QUOTATION, PURCHASE_ORDER, INVOICE, RECEIPT }

    public record Summary(Type type, UUID id, UUID bookingId, String bookingReference, String reference,
                          BigDecimal amount, Instant documentAt, String status) {}

    public record Page(List<Summary> items, int page, int size, long total) {}

    public record Detail(Type type, JsonNode document) {}

    public record Pdf(String reference, byte[] bytes) {}
}
