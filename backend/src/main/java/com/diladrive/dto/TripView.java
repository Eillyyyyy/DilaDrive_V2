package com.diladrive.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import com.diladrive.model.Trip.Status;

public record TripView(UUID id, UUID bookingId, String bookingReference, Status status, Customer customer,
                       String driverName, VehicleSummary vehicle, OffsetDateTime pickupAt, String pickupAddress,
                       String dropoffAddress, Integer passengers, BookingInput.Luggage luggage,
                       String specialRequest, BookingView.Flight flight, Milestones milestones, Boolean proofAvailable,
                       BigDecimal estimatedFare, BigDecimal finalFare, Charges charges, List<History> assignmentHistory,
                       OffsetDateTime proofUploadedAt, OffsetDateTime assignmentConfirmedAt) {
    public record Customer(String name, String phone) {}
    public record VehicleSummary(String registrationNumber, String brand, String model) {}
    public record Milestones(OffsetDateTime onTheWayAt, OffsetDateTime arrivedPickupAt, OffsetDateTime pickedUpAt,
                             OffsetDateTime arrivedDestinationAt, OffsetDateTime completedAt) {}
    public record History(UUID id, String driverName, String registrationNumber, String status,
                          OffsetDateTime reservedFrom, OffsetDateTime reservedUntil, OffsetDateTime confirmedAt) {}
    public record Charges(BigDecimal baseFare, BigDecimal tollFee, BigDecimal parkingFee, int extraMinutes,
                          BigDecimal extraHourRate, BigDecimal extraCharge, BigDecimal finalFare,
                          UUID confirmedBy, OffsetDateTime confirmedAt) {}
    public record Page(List<TripView> items, int page, int size, long total) {}
    public enum Scope { TODAY, UPCOMING, ACTIVE, COMPLETED }
}
