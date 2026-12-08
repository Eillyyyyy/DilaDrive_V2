package com.diladrive.mapper;

import java.util.List;
import com.diladrive.dto.BookingInput;
import com.diladrive.dto.BookingView;
import com.diladrive.dto.TripView;
import com.diladrive.model.Account.Role;
import com.diladrive.model.Assignment;
import com.diladrive.model.Trip;
import org.springframework.stereotype.Component;

import static com.diladrive.mapper.BookingMapper.local;

@Component
public class TripMapper {
    public TripView view(Trip trip, Role role, List<Assignment> history) {
        var booking = trip.getBooking();
        var assignment = trip.getAssignment();
        var vehicle = assignment.getVehicle();
        var account = booking.getCustomer().getAccount();
        boolean operational = role != Role.CUSTOMER;
        boolean admin = role == Role.ADMIN || role == Role.SUPER_ADMIN;
        return new TripView(trip.getId(), booking.getId(), booking.getReference(), trip.getStatus(),
                operational ? new TripView.Customer(account.getFullName(), account.getPhone()) : null,
                assignment.getDriver().getAccount().getFullName(),
                new TripView.VehicleSummary(vehicle.getPlateNumber(), vehicle.getBrand(), vehicle.getModel()),
                local(booking.getPickupAt()), booking.getPickupAddress(), booking.getDropoffAddress(),
                operational ? booking.getPassengers() : null,
                operational ? new BookingInput.Luggage(booking.getLuggageSmall(), booking.getLuggageMedium(), booking.getLuggageLarge()) : null,
                operational ? booking.getSpecialRequest() : null,
                operational && booking.getFlightNumber() != null
                        ? new BookingView.Flight(booking.getFlightNumber(), local(booking.getFlightAt())) : null,
                new TripView.Milestones(local(trip.getOnTheWayAt()), local(trip.getArrivedPickupAt()), local(trip.getPickedUpAt()),
                        local(trip.getArrivedDestinationAt()), local(trip.getCompletedAt())),
                operational ? trip.getProofKey() != null : null,
                booking.getEstimatedFare(), trip.getChargesConfirmedAt() == null ? null : trip.getFinalFare(),
                admin ? charges(trip) : null,
                history.stream().map(a -> new TripView.History(a.getId(), a.getDriver().getAccount().getFullName(),
                        a.getVehicle().getPlateNumber(), a.getStatus().name(), local(a.getReservedFrom()),
                        local(a.getReservedUntil()), local(a.getAssignedAt()))).toList(),
                admin ? local(trip.getProofUploadedAt()) : null,
                admin ? local(assignment.getAssignedAt()) : null);
    }

    private TripView.Charges charges(Trip trip) {
        if (trip.getChargesConfirmedAt() == null) return null;
        var extra = trip.getFinalFare().subtract(trip.getBaseFare()).subtract(trip.getTollFee()).subtract(trip.getParkingFee());
        return new TripView.Charges(trip.getBaseFare(), trip.getTollFee(), trip.getParkingFee(), trip.getExtraMinutes(),
                trip.getExtraHourRate(), extra, trip.getFinalFare(), trip.getChargesConfirmedBy().getId(),
                local(trip.getChargesConfirmedAt()));
    }
}
