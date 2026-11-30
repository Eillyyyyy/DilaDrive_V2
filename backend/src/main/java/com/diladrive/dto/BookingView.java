package com.diladrive.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import com.diladrive.model.Booking.Status;

public record BookingView(UUID id, String reference, Status status, Customer customer, Category category,
                          BookingInput.Location pickup, BookingInput.Location dropoff, OffsetDateTime pickupAt,
                          OffsetDateTime estimatedEndAt, int bufferMinutes, int passengers, BookingInput.Luggage luggage,
                          String specialRequest, Flight flight, BigDecimal distanceKm, BigDecimal rateSnapshot,
                          BigDecimal extraHourRateSnapshot, BigDecimal estimatedFare, boolean quotationRequired,
                          boolean purchaseOrderRequired, String rejectionReason, UUID verifiedBy,
                          OffsetDateTime verifiedAt, Resource assignedResource) {
    public record Customer(UUID id, String fullName) {}
    public record Category(UUID id, String name, BigDecimal ratePerKm, BigDecimal estimatedFare) {}
    public record Flight(String number, OffsetDateTime at) {}
    public record Resource(UUID driverId, String driverName, UUID vehicleId, String registrationNumber) {}
    public record Estimate(BigDecimal distanceKm, OffsetDateTime pickupAt, OffsetDateTime estimatedEndAt,
                           int bufferMinutes, long luggagePoints, UUID recommendedCategoryId,
                           List<Category> categories) {}
}
