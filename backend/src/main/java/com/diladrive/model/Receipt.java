package com.diladrive.model;

import java.math.BigDecimal;
import java.time.Instant;


import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

import org.hibernate.annotations.Immutable;

@Entity
@Table(name = "receipt")
@Immutable
public class Receipt extends UuidEntity {
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "invoice_id", nullable = false, unique = true)
    private Invoice invoice;

    @Column(name = "number", nullable = false, unique = true, columnDefinition = "text")
    private String number;

    @Column(name = "amount_received", nullable = false, precision = 12, scale = 2)
    private BigDecimal amountReceived;

    @Column(name = "payment_method", nullable = false, columnDefinition = "text")
    private String paymentMethod;

    @Column(name = "payment_date", nullable = false)
    private Instant paymentDate;

    @Column(name = "payment_reference", columnDefinition = "text")
    private String paymentReference;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "issued_by", nullable = false)
    private Account issuedBy;

    @Column(name = "issued_at", nullable = false)
    private Instant issuedAt;

    @Column(name = "remarks", columnDefinition = "text")
    private String remarks;

    protected Receipt() {
    }

    public Receipt(Invoice invoice, String number, String method, Instant paymentDate,
                   String paymentReference, Account admin, Instant issuedAt, String remarks) {
        this.invoice = invoice;
        this.number = number;
        this.amountReceived = invoice.getAmount();
        this.paymentMethod = method;
        this.paymentDate = paymentDate;
        this.paymentReference = paymentReference;
        this.issuedBy = admin;
        this.issuedAt = issuedAt;
        this.remarks = remarks;
    }

    public Invoice getInvoice() { return invoice; }
    public String getNumber() { return number; }
    public BigDecimal getAmountReceived() { return amountReceived; }
    public String getPaymentMethod() { return paymentMethod; }
    public Instant getPaymentDate() { return paymentDate; }
    public String getPaymentReference() { return paymentReference; }
    public Account getIssuedBy() { return issuedBy; }
    public Instant getIssuedAt() { return issuedAt; }
    public String getRemarks() { return remarks; }
}
