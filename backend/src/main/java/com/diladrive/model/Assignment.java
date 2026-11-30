package com.diladrive.model;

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
@Table(name = "assignment")
public class Assignment extends UuidEntity {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "booking_id", nullable = false)
    private Booking booking;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "driver_id", nullable = false)
    private Driver driver;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "vehicle_id", nullable = false)
    private Vehicle vehicle;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_by")
    private Account assignedBy;

    @Column(name = "reserved_from", nullable = false)
    private Instant reservedFrom;

    @Column(name = "reserved_until", nullable = false)
    private Instant reservedUntil;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    private Status status;

    @Column(name = "assigned_at")
    private Instant assignedAt;

    @Column(name = "reassignment_reason", columnDefinition = "text")
    private String reassignmentReason;

    @Column(name = "emergency_flag", nullable = false)
    private boolean emergencyFlag;

    protected Assignment() {
    }

    public Assignment(Booking booking, Vehicle vehicle, Instant start, Instant end) {
        this.booking = booking;
        this.vehicle = vehicle;
        this.driver = vehicle.getDriver();
        this.reservedFrom = start;
        this.reservedUntil = end;
        this.status = Status.HELD;
    }

    public Driver getDriver() { return driver; }
    public Booking getBooking() { return booking; }
    public Vehicle getVehicle() { return vehicle; }
    public Status getStatus() { return status; }
    public Instant getReservedFrom() { return reservedFrom; }
    public Instant getReservedUntil() { return reservedUntil; }
    public void release() { status = Status.RELEASED; }
    public void complete() { status = Status.COMPLETED; }
    public Instant getAssignedAt() { return assignedAt; }

    public void markReassigned() { status = Status.REASSIGNED; }

    public void confirm(Account admin, Instant at, String reason, boolean emergency) {
        status = Status.CONFIRMED;
        assignedBy = admin;
        assignedAt = at;
        reassignmentReason = reason;
        emergencyFlag = emergency;
    }

    public enum Status {
        HELD, CONFIRMED, RELEASED, REASSIGNED, COMPLETED
    }
}
