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
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "trip")
public class Trip extends UuidEntity {
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "assignment_id", nullable = false, unique = true)
    private Assignment assignment;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "booking_id", nullable = false, unique = true)
    private Booking booking;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 30)
    private Status status;

    @Column(name = "on_the_way_at")
    private Instant onTheWayAt;

    @Column(name = "arrived_pickup_at")
    private Instant arrivedPickupAt;

    @Column(name = "picked_up_at")
    private Instant pickedUpAt;

    @Column(name = "arrived_destination_at")
    private Instant arrivedDestinationAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "proof_image_url", columnDefinition = "text")
    private String proofImageUrl;

    @Column(name = "proof_uploaded_at")
    private Instant proofUploadedAt;

    @Column(name = "base_fare", precision = 12, scale = 2)
    private BigDecimal baseFare;

    @Column(name = "toll_fee", precision = 12, scale = 2)
    private BigDecimal tollFee;

    @Column(name = "parking_fee", precision = 12, scale = 2)
    private BigDecimal parkingFee;

    @Column(name = "extra_minutes")
    private Integer extraMinutes;

    @Column(name = "extra_hour_rate", precision = 12, scale = 2)
    private BigDecimal extraHourRate;

    @Column(name = "final_fare", precision = 12, scale = 2)
    private BigDecimal finalFare;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "charges_confirmed_by")
    private Account chargesConfirmedBy;

    @Column(name = "charges_confirmed_at")
    private Instant chargesConfirmedAt;

    protected Trip() {
    }

    public Trip(Booking booking, Assignment assignment) {
        this.booking = booking;
        this.assignment = assignment;
        this.status = Status.ASSIGNED;
    }

    public Assignment getAssignment() { return assignment; }
    public Status getStatus() { return status; }
    public Booking getBooking() { return booking; }
    public Instant getOnTheWayAt() { return onTheWayAt; }
    public Instant getArrivedPickupAt() { return arrivedPickupAt; }
    public Instant getArrivedDestinationAt() { return arrivedDestinationAt; }
    public Instant getCompletedAt() { return completedAt; }
    public Instant getProofUploadedAt() { return proofUploadedAt; }
    public BigDecimal getBaseFare() { return baseFare; }
    public BigDecimal getTollFee() { return tollFee; }
    public BigDecimal getParkingFee() { return parkingFee; }
    public Integer getExtraMinutes() { return extraMinutes; }
    public BigDecimal getExtraHourRate() { return extraHourRate; }
    public BigDecimal getFinalFare() { return finalFare; }
    public Instant getChargesConfirmedAt() { return chargesConfirmedAt; }
    public Account getChargesConfirmedBy() { return chargesConfirmedBy; }

    public void confirmCharges(BigDecimal base, BigDecimal toll, BigDecimal parking, int minutes,
                               BigDecimal hourlyRate, BigDecimal total, Account admin, Instant confirmedAt) {
        baseFare = base;
        tollFee = toll;
        parkingFee = parking;
        extraMinutes = minutes;
        extraHourRate = hourlyRate;
        finalFare = total;
        chargesConfirmedBy = admin;
        chargesConfirmedAt = confirmedAt;
    }
    public String getProofKey() { return proofImageUrl; }

    public void replaceProof(String key, Instant at) {
        proofImageUrl = key;
        proofUploadedAt = at;
    }

    public Instant lastMilestone() {
        return switch (status) {
            case ASSIGNED -> assignment.getAssignedAt();
            case ON_THE_WAY -> onTheWayAt;
            case ARRIVED_PICKUP -> arrivedPickupAt;
            case PICKED_UP -> pickedUpAt;
            case ARRIVED_DESTINATION -> arrivedDestinationAt;
            case COMPLETED -> completedAt;
        };
    }

    public void recordMilestone(Status next, Instant at) {
        switch (next) {
            case ASSIGNED -> throw new IllegalArgumentException("ASSIGNED is an initial state");
            case ON_THE_WAY -> onTheWayAt = at;
            case ARRIVED_PICKUP -> arrivedPickupAt = at;
            case PICKED_UP -> pickedUpAt = at;
            case ARRIVED_DESTINATION -> arrivedDestinationAt = at;
            case COMPLETED -> completedAt = at;
        }
        status = next;
    }
    public Instant getPickedUpAt() { return pickedUpAt; }

    public void reassignTo(Assignment replacement) {
        assignment = replacement;
    }

    public enum Status {
        ASSIGNED, ON_THE_WAY, ARRIVED_PICKUP, PICKED_UP, ARRIVED_DESTINATION, COMPLETED
    }
}
