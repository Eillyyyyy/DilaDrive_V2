package com.diladrive.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;


import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "purchase_order")
public class PurchaseOrder extends UuidEntity {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "booking_id", nullable = false)
    private Booking booking;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "quotation_id")
    private Quotation quotation;

    @Column(name = "reference", nullable = false, columnDefinition = "text")
    private String reference;

    @Column(name = "po_date", nullable = false)
    private LocalDate poDate;

    @Column(name = "amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;

    @Column(name = "document_url", nullable = false, columnDefinition = "text")
    private String documentUrl;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recorded_by", nullable = false)
    private Account recordedBy;

    @Column(name = "recorded_at", nullable = false)
    private Instant recordedAt;

    @Column(name = "remarks", columnDefinition = "text")
    private String remarks;

    protected PurchaseOrder() {
    }

    public PurchaseOrder(Booking booking, Quotation quotation, String reference, LocalDate date,
                         BigDecimal amount, String remarks, String documentUrl, Account admin, Instant now) {
        this.booking = booking;
        this.quotation = quotation;
        this.reference = reference;
        this.poDate = date;
        this.amount = amount;
        this.remarks = remarks;
        this.documentUrl = documentUrl;
        this.recordedBy = admin;
        this.recordedAt = now;
    }

    public Booking getBooking() { return booking; }
    public Quotation getQuotation() { return quotation; }
    public String getReference() { return reference; }
    public LocalDate getPoDate() { return poDate; }
    public BigDecimal getAmount() { return amount; }
    public String getDocumentUrl() { return documentUrl; }
    public Instant getRecordedAt() { return recordedAt; }
    public String getRemarks() { return remarks; }
}
