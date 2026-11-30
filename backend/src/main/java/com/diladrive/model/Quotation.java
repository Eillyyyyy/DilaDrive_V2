package com.diladrive.model;

import java.math.BigDecimal;
import java.time.Instant;

import com.fasterxml.jackson.databind.JsonNode;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "quotation")
public class Quotation extends UuidEntity {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "booking_id", nullable = false)
    private Booking booking;

    @Column(name = "number", nullable = false, unique = true, columnDefinition = "text")
    private String number;

    @Column(name = "revision", nullable = false)
    private int revision;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private Status status;

    @Column(name = "amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(name = "valid_until", nullable = false)
    private Instant validUntil;

    @Column(name = "terms", columnDefinition = "text")
    private String terms;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "issued_by")
    private Account issuedBy;

    @Column(name = "issued_at")
    private Instant issuedAt;

    @Column(name = "responded_at")
    private Instant respondedAt;

    @Column(name = "rejection_reason", columnDefinition = "text")
    private String rejectionReason;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "snapshot", columnDefinition = "jsonb")
    private JsonNode snapshot;

    protected Quotation() {
    }

    public Quotation(Booking booking, String number, int revision, Instant validUntil, String terms) {
        this.booking = booking;
        this.number = number;
        this.revision = revision;
        this.status = Status.DRAFT;
        updateDraft(validUntil, terms);
    }

    public void updateDraft(Instant validity, String text) {
        amount = booking.getEstimatedFare();
        validUntil = validity;
        terms = text;
    }

    public void issue(Account admin, Instant now, JsonNode document) {
        issuedBy = admin;
        issuedAt = now;
        snapshot = document;
        status = Status.ISSUED;
    }

    public void supersede() { status = Status.SUPERSEDED; }
    public void expire() { status = Status.EXPIRED; }
    public void respond(boolean approved, Instant now, String reason) {
        status = approved ? Status.APPROVED : Status.REJECTED;
        respondedAt = now;
        rejectionReason = reason;
    }
    public Booking getBooking() { return booking; }
    public String getNumber() { return number; }
    public int getRevision() { return revision; }
    public Status getStatus() { return status; }
    public BigDecimal getAmount() { return amount; }
    public Instant getValidUntil() { return validUntil; }
    public String getTerms() { return terms; }
    public Instant getIssuedAt() { return issuedAt; }
    public Instant getRespondedAt() { return respondedAt; }
    public String getRejectionReason() { return rejectionReason; }
    public JsonNode getSnapshot() { return snapshot; }

    public enum Status {
        DRAFT, ISSUED, APPROVED, REJECTED, EXPIRED, SUPERSEDED
    }
}
