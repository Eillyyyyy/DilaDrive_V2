package com.diladrive.dto;

import java.time.Instant;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record QuotationInput(@NotNull Instant validUntil, @Size(max = 2000) String terms) {
    public enum Decision { APPROVE, REJECT }
    public record Response(@NotNull Decision decision, @Size(max = 2000) String rejectionReason) {}
}
