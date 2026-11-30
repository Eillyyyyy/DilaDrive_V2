package com.diladrive.model;

import java.math.BigDecimal;
import java.time.Instant;

import com.fasterxml.jackson.databind.JsonNode;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "invoice")
@Immutable
public class Invoice extends UuidEntity {
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "trip_id", nullable = false, unique = true)
    private Trip trip;

    @Column(name = "number", nullable = false, unique = true, columnDefinition = "text")
    private String number;

    @Column(name = "amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "issued_by", nullable = false)
    private Account issuedBy;

    @Column(name = "issued_at", nullable = false)
    private Instant issuedAt;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "snapshot", nullable = false, columnDefinition = "jsonb")
    private JsonNode snapshot;

    protected Invoice() {
    }

    public Invoice(Trip trip, String number, Account admin, Instant issuedAt, JsonNode snapshot) {
        this.trip = trip;
        this.number = number;
        this.amount = trip.getFinalFare();
        this.issuedBy = admin;
        this.issuedAt = issuedAt;
        this.snapshot = snapshot;
    }

    public Trip getTrip() { return trip; }
    public String getNumber() { return number; }
    public BigDecimal getAmount() { return amount; }
    public Instant getIssuedAt() { return issuedAt; }
    public JsonNode getSnapshot() { return snapshot; }
}
