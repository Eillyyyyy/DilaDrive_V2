package com.diladrive.model;

import java.math.BigDecimal;
import java.time.Instant;


import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;


@Entity
@Table(name = "booking")
public class Booking extends UuidEntity {
    @Column(name = "reference", nullable = false, unique = true, columnDefinition = "text")
    private String reference;

    @Column(name = "legacy_reference", unique = true, columnDefinition = "text")
    private String legacyReference;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    private Customer customer;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private VehicleCategory category;

    @Column(name = "pickup_address", nullable = false, columnDefinition = "text")
    private String pickupAddress;

    @Column(name = "pickup_lat", nullable = false, precision = 9, scale = 6)
    private BigDecimal pickupLat;

    @Column(name = "pickup_lng", nullable = false, precision = 9, scale = 6)
    private BigDecimal pickupLng;

    @Column(name = "dropoff_address", nullable = false, columnDefinition = "text")
    private String dropoffAddress;

    @Column(name = "dropoff_lat", nullable = false, precision = 9, scale = 6)
    private BigDecimal dropoffLat;

    @Column(name = "dropoff_lng", nullable = false, precision = 9, scale = 6)
    private BigDecimal dropoffLng;

    @Column(name = "pickup_at", nullable = false)
    private Instant pickupAt;

    @Column(name = "estimated_end_at", nullable = false)
    private Instant estimatedEndAt;

    @Column(name = "buffer_minutes", nullable = false)
    private int bufferMinutes;

    @Column(name = "passengers", nullable = false)
    private int passengers;

    @Column(name = "luggage_small", nullable = false)
    private int luggageSmall;

    @Column(name = "luggage_medium", nullable = false)
    private int luggageMedium;

    @Column(name = "luggage_large", nullable = false)
    private int luggageLarge;

    @Column(name = "special_request", columnDefinition = "text")
    private String specialRequest;

    @Column(name = "flight_number", columnDefinition = "text")
    private String flightNumber;

    @Column(name = "flight_at")
    private Instant flightAt;

    @Column(name = "distance_km", nullable = false, precision = 12, scale = 2)
    private BigDecimal distanceKm;

    @Column(name = "rate_snapshot", nullable = false, precision = 12, scale = 2)
    private BigDecimal rateSnapshot;

    @Column(name = "extra_hour_rate_snapshot", nullable = false, precision = 12, scale = 2)
    private BigDecimal extraHourRateSnapshot;

    @Column(name = "estimated_fare", nullable = false, precision = 12, scale = 2)
    private BigDecimal estimatedFare;

    @Column(name = "quotation_required", nullable = false)
    private boolean quotationRequired;

    @Column(name = "po_required", nullable = false)
    private boolean poRequired;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private Status status;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "verified_by")
    private Account verifiedBy;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "rejection_reason", columnDefinition = "text")
    private String rejectionReason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public Instant getCreatedAt() { return createdAt; }

    protected Booking() {
    }

    public Booking(String reference, Customer customer, Instant createdAt) {
        this.reference = reference;
        this.customer = customer;
        this.createdAt = createdAt;
        this.status = Status.PENDING;
    }

    public void cancel() { status = Status.CANCELLED; }
    public void startTrip() { status = Status.IN_PROGRESS; }
    public void completeTrip() { status = Status.COMPLETED; }

    public void approve(Account admin, Instant at) {
        status = Status.ASSIGNED;
        verifiedBy = admin;
        verifiedAt = at;
    }

    public void reject(Account admin, Instant at, String reason) {
        status = Status.REJECTED;
        verifiedBy = admin;
        verifiedAt = at;
        rejectionReason = reason;
    }

    public void replaceDetails(Details details) {
        category = details.category();
        pickupAddress = details.pickupAddress();
        pickupLat = details.pickupLat();
        pickupLng = details.pickupLng();
        dropoffAddress = details.dropoffAddress();
        dropoffLat = details.dropoffLat();
        dropoffLng = details.dropoffLng();
        pickupAt = details.pickupAt();
        estimatedEndAt = details.estimatedEndAt();
        bufferMinutes = details.bufferMinutes();
        passengers = details.passengers();
        luggageSmall = details.luggageSmall();
        luggageMedium = details.luggageMedium();
        luggageLarge = details.luggageLarge();
        specialRequest = details.specialRequest();
        flightNumber = details.flightNumber();
        flightAt = details.flightAt();
        distanceKm = details.distanceKm();
        rateSnapshot = details.rateSnapshot();
        extraHourRateSnapshot = details.extraHourRateSnapshot();
        estimatedFare = details.estimatedFare();
        quotationRequired = details.quotationRequired();
        poRequired = details.poRequired();
    }

    public record Details(VehicleCategory category,
                          String pickupAddress,
                          BigDecimal pickupLat,
                          BigDecimal pickupLng,
                          String dropoffAddress,
                          BigDecimal dropoffLat,
                          BigDecimal dropoffLng,
                          Instant pickupAt,
                          Instant estimatedEndAt,
                          int bufferMinutes,
                          int passengers,
                          int luggageSmall,
                          int luggageMedium,
                          int luggageLarge,
                          String specialRequest,
                          String flightNumber,
                          Instant flightAt,
                          BigDecimal distanceKm,
                          BigDecimal rateSnapshot,
                          BigDecimal extraHourRateSnapshot,
                          BigDecimal estimatedFare,
                          boolean quotationRequired,
                          boolean poRequired) {}

    public String getReference() { return reference; }
    public String getLegacyReference() { return legacyReference; }
    public Customer getCustomer() { return customer; }
    public VehicleCategory getCategory() { return category; }
    public String getPickupAddress() { return pickupAddress; }
    public BigDecimal getPickupLat() { return pickupLat; }
    public BigDecimal getPickupLng() { return pickupLng; }
    public String getDropoffAddress() { return dropoffAddress; }
    public BigDecimal getDropoffLat() { return dropoffLat; }
    public BigDecimal getDropoffLng() { return dropoffLng; }
    public Instant getPickupAt() { return pickupAt; }
    public Instant getEstimatedEndAt() { return estimatedEndAt; }
    public int getBufferMinutes() { return bufferMinutes; }
    public int getPassengers() { return passengers; }
    public int getLuggageSmall() { return luggageSmall; }
    public int getLuggageMedium() { return luggageMedium; }
    public int getLuggageLarge() { return luggageLarge; }
    public String getSpecialRequest() { return specialRequest; }
    public String getFlightNumber() { return flightNumber; }
    public Instant getFlightAt() { return flightAt; }
    public BigDecimal getDistanceKm() { return distanceKm; }
    public BigDecimal getRateSnapshot() { return rateSnapshot; }
    public BigDecimal getExtraHourRateSnapshot() { return extraHourRateSnapshot; }
    public BigDecimal getEstimatedFare() { return estimatedFare; }
    public boolean getQuotationRequired() { return quotationRequired; }
    public boolean getPoRequired() { return poRequired; }
    public Status getStatus() { return status; }
    public Account getVerifiedBy() { return verifiedBy; }
    public Instant getVerifiedAt() { return verifiedAt; }
    public String getRejectionReason() { return rejectionReason; }

    public enum Status {
        PENDING, ASSIGNED, IN_PROGRESS, COMPLETED, CANCELLED, REJECTED
    }
}
