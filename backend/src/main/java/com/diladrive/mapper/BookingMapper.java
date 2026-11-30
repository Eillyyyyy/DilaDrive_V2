package com.diladrive.mapper;

import com.diladrive.model.Assignment;
import com.diladrive.dto.BookingInput;
import com.diladrive.dto.BookingView;
import com.diladrive.model.Booking;
import com.diladrive.service.BookingPlan;
import java.time.Instant;
import java.time.OffsetDateTime;
import org.springframework.stereotype.Component;

@Component
public class BookingMapper {
    public BookingView view(Booking booking, Assignment assignment) {
        var account = booking.getCustomer().getAccount();
        var category = booking.getCategory();
        return new BookingView(booking.getId(), booking.getReference(), booking.getStatus(),
                new BookingView.Customer(account.getId(), account.getFullName()),
                new BookingView.Category(category.getId(), category.getName(), booking.getRateSnapshot(), booking.getEstimatedFare()),
                new BookingInput.Location(booking.getPickupAddress(), booking.getPickupLat(), booking.getPickupLng()),
                new BookingInput.Location(booking.getDropoffAddress(), booking.getDropoffLat(), booking.getDropoffLng()),
                local(booking.getPickupAt()), local(booking.getEstimatedEndAt()), booking.getBufferMinutes(), booking.getPassengers(),
                new BookingInput.Luggage(booking.getLuggageSmall(), booking.getLuggageMedium(), booking.getLuggageLarge()),
                booking.getSpecialRequest(),
                booking.getFlightNumber() == null ? null : new BookingView.Flight(booking.getFlightNumber(), local(booking.getFlightAt())),
                booking.getDistanceKm(), booking.getRateSnapshot(), booking.getExtraHourRateSnapshot(), booking.getEstimatedFare(),
                booking.getQuotationRequired(), booking.getPoRequired(), booking.getRejectionReason(),
                booking.getVerifiedBy() == null ? null : booking.getVerifiedBy().getId(), local(booking.getVerifiedAt()),
                assignment == null ? null : resource(assignment));
    }

    public BookingView.Resource resource(Assignment assignment) {
        var driver = assignment.getDriver();
        var vehicle = assignment.getVehicle();
        return new BookingView.Resource(driver.getAccountId(), driver.getAccount().getFullName(),
                vehicle.getId(), vehicle.getPlateNumber());
    }

    public BookingView.Resource resource(com.diladrive.model.Vehicle vehicle) {
        var driver = vehicle.getDriver();
        return new BookingView.Resource(driver.getAccountId(), driver.getAccount().getFullName(),
                vehicle.getId(), vehicle.getPlateNumber());
    }

    public static OffsetDateTime local(Instant date) {
        return date == null ? null : date.atZone(BookingPlan.ZONE).toOffsetDateTime();
    }
}
