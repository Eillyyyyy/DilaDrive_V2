package com.diladrive.service;

import java.time.Clock;
import java.util.UUID;

import com.diladrive.model.Account;
import com.diladrive.model.Customer;
import com.diladrive.repository.AccountRepository;
import com.diladrive.dto.AssignmentInput.Decision;
import com.diladrive.dto.AssignmentInput.Review;
import com.diladrive.dto.AssignmentInput.Reassign;
import com.diladrive.dto.AssignmentView;
import com.diladrive.model.Assignment;
import com.diladrive.repository.AssignmentRepository;
import com.diladrive.dto.BookingView;
import com.diladrive.model.Booking;
import com.diladrive.mapper.BookingMapper;
import com.diladrive.repository.BookingDocumentRepository;
import com.diladrive.repository.BookingRepository;
import com.diladrive.exception.ServiceProblem;
import com.diladrive.model.Trip;
import com.diladrive.repository.TripRepository;
import com.diladrive.repository.VehicleRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.diladrive.exception.ServiceProblem.Kind.*;

@Service
public class AssignmentService {
    private final ActiveAccountService auth;
    private final AccountRepository accounts;
    private final BookingRepository bookings;
    private final AssignmentRepository assignments;
    private final TripRepository trips;
    private final BookingDocumentRepository documents;
    private final BookingEligibility eligibility;
    private final ReservationResources resources;
    private final BookingNotifications notifications;
    private final BookingMapper mapper;
    private final Clock clock;
    private final VehicleRepository vehicles;

    public AssignmentService(ActiveAccountService auth, AccountRepository accounts, BookingRepository bookings,
                             AssignmentRepository assignments, TripRepository trips, BookingDocumentRepository documents,
                             BookingEligibility eligibility, ReservationResources resources, BookingNotifications notifications,
                             BookingMapper mapper, Clock clock, VehicleRepository vehicles) {
        this.auth = auth;
        this.accounts = accounts;
        this.bookings = bookings;
        this.assignments = assignments;
        this.trips = trips;
        this.documents = documents;
        this.eligibility = eligibility;
        this.resources = resources;
        this.notifications = notifications;
        this.mapper = mapper;
        this.clock = clock;
        this.vehicles = vehicles;
    }

    @Transactional
    public BookingView decide(UUID actor, UUID id, Review review) {
        Account admin = administrator(actor);
        var booking = lockBooking(id);
        if (booking.getStatus() != Booking.Status.PENDING) {
            throw new ServiceProblem(CONFLICT, "Only pending bookings can be reviewed");
        }
        var held = current(id, Assignment.Status.HELD);
        if (review.decision() == Decision.REJECT) {
            var reason = reason(review.reason());
            if (reason == null || review.replacementVehicleId() != null) {
                throw new ServiceProblem(INVALID, "Rejection requires a reason and cannot select a replacement");
            }
            held.release();
            booking.reject(admin, clock.instant(), reason);
            notifications.send(booking.getCustomer().getAccount(), booking, "BOOKING_REJECTED", "Booking rejected");
            return mapper.view(booking, null);
        }
        return approve(admin, booking, held, review.replacementVehicleId());
    }

    private BookingView approve(Account admin, Booking booking, Assignment held, UUID replacement) {
        Customer customer;
        try {
            customer = eligibility.require(booking.getCustomer().getAccount().getId(), true);
        } catch (AccessDeniedException exception) {
            throw new ServiceProblem(CONFLICT, "The booking customer is no longer active");
        }
        var plan = BookingPlan.persisted(booking);
        var category = booking.getCategory().getId();
        UUID originalVehicle = held.getVehicle().getId();
        boolean reuse = replacement == null || originalVehicle.equals(replacement);
        var selected = reuse ? originalVehicle : replacement;
        var candidate = resources.candidates(plan, held.getId()).stream()
                .filter(c -> c.getVehicleId().equals(selected) && c.getCategoryId().equals(category))
                .filter(c -> !reuse || c.getDriverId().equals(held.getDriver().getAccountId()))
                .findFirst().orElseThrow(() -> new ServiceProblem(CONFLICT,
                        "The selected resource is no longer suitable. Select an eligible replacement for the same category"));
        if (reuse && (!held.getReservedFrom().equals(plan.pickup()) || !held.getReservedUntil().equals(plan.until()))) {
            throw new ServiceProblem(CONFLICT, "The hold differs from the booking schedule. Select an eligible replacement");
        }
        var vehicle = resources.lockAndCheck(candidate, held.getDriver().getAccountId(), originalVehicle,
                category, plan, held.getId());
        var now = clock.instant();
        if (plan.pickup().isBefore(now)) throw new ServiceProblem(CONFLICT, "The scheduled pickup has passed");
        checkDocuments(booking, customer);

        Assignment confirmed = held;
        if (!reuse) {
            held.release();
            assignments.saveAndFlush(held);
            confirmed = new Assignment(booking, vehicle, plan.pickup(), plan.until());
        }
        confirmed.confirm(admin, now, null, false);
        assignments.saveAndFlush(confirmed);
        booking.approve(admin, now);
        var trip = trips.saveAndFlush(new Trip(booking, confirmed));
        notifications.send(customer.getAccount(), booking, "BOOKING_APPROVED", "Booking approved");
        notifications.sendTrip(confirmed.getDriver().getAccount(), booking, trip.getId(), "DRIVER_ASSIGNED", "Trip assigned");
        return mapper.view(booking, confirmed, true);
    }

    private void checkDocuments(Booking booking, Customer customer) {
        UUID id = booking.getId();
        if ((booking.getQuotationRequired() || documents.hasApprovedQuotation(id))
                && !documents.hasMatchingApprovedQuotation(id, booking.getEstimatedFare())) {
            throw new ServiceProblem(CONFLICT, "An approved quotation matching the booked fare is required");
        }
        if (booking.getPoRequired() && (customer.getCustomerType() != Customer.CustomerType.CORPORATE
                || !documents.hasMatchingPurchaseOrder(id, booking.getEstimatedFare()))) {
            throw new ServiceProblem(CONFLICT, "A recorded purchase order is required for this corporate booking");
        }
    }

    @Transactional(readOnly = true)
    public AssignmentView.ReplacementOptions replacements(UUID actor, UUID id) {
        auth.requireAdmin(actor);
        var booking = bookings.findById(id).orElseThrow(() -> new ServiceProblem(MISSING, "Booking not found"));
        boolean pending = booking.getStatus() == Booking.Status.PENDING;
        if (!pending) requireAssignedBooking(booking);
        var current = current(id, pending ? Assignment.Status.HELD : Assignment.Status.CONFIRMED);
        var plan = BookingPlan.persisted(booking);
        if (!clock.instant().isBefore(plan.pickup())) throw new ServiceProblem(CONFLICT, "The scheduled pickup has passed");
        if (!pending) {
            checkTrip(trips.findByBookingId(id).orElseThrow(AssignmentService::missingTrip), current);
            checkWindow(plan, current);
        }
        var options = resources.candidates(plan, current.getId()).stream()
                .filter(c -> c.getCategoryId().equals(booking.getCategory().getId()))
                .filter(c -> !c.getVehicleId().equals(current.getVehicle().getId()))
                .map(c -> vehicles.findById(c.getVehicleId())).flatMap(java.util.Optional::stream)
                .filter(v -> v.getDriver() != null).map(mapper::resource).toList();
        return new AssignmentView.ReplacementOptions(current.getId(), options);
    }

    @Transactional
    public AssignmentView.Reassigned reassign(UUID actor, UUID id, Reassign request) {
        Account admin = administrator(actor);
        var booking = lockBooking(id);
        requireAssignedBooking(booking);
        var current = current(id, Assignment.Status.CONFIRMED);
        if (!current.getId().equals(request.expectedAssignmentId())) {
            throw new ServiceProblem(CONFLICT, "The assignment changed. Reload the eligible replacements");
        }
        UUID previousVehicle = current.getVehicle().getId();
        if (previousVehicle.equals(request.replacementVehicleId())) {
            throw new ServiceProblem(INVALID, "Select a different replacement vehicle");
        }

        var plan = BookingPlan.persisted(booking);
        checkWindow(plan, current);
        String reason = reason(request.reason());
        ReassignmentPolicy.validate(clock.instant(), plan.pickup(), request.emergency(), reason);
        UUID category = booking.getCategory().getId();
        var candidate = resources.select(plan, category, request.replacementVehicleId(), current.getId());
        var vehicle = resources.lockAndCheck(candidate, current.getDriver().getAccountId(), previousVehicle,
                category, plan, current.getId());
        var trip = trips.findForUpdate(id).orElseThrow(AssignmentService::missingTrip);
        checkTrip(trip, current);
        var now = clock.instant();
        ReassignmentPolicy.validate(now, plan.pickup(), request.emergency(), reason);

        current.markReassigned();
        assignments.saveAndFlush(current);
        var replacement = new Assignment(booking, vehicle, plan.pickup(), plan.until());
        replacement.confirm(admin, now, reason, request.emergency());
        assignments.saveAndFlush(replacement);
        trip.reassignTo(replacement);
        trips.saveAndFlush(trip);
        notifications.send(booking.getCustomer().getAccount(), booking, "TRIP_REASSIGNED", "Trip reassigned");
        notifications.sendTrip(current.getDriver().getAccount(), booking, trip.getId(), "DRIVER_REMOVED", "Trip assignment removed");
        notifications.sendTrip(replacement.getDriver().getAccount(), booking, trip.getId(), "DRIVER_ASSIGNED", "Replacement trip assigned");
        return new AssignmentView.Reassigned(current.getId(), replacement.getId(), trip.getId(), mapper.view(booking, replacement, true));
    }

    private static void requireAssignedBooking(Booking booking) {
        if (booking.getStatus() != Booking.Status.ASSIGNED && booking.getStatus() != Booking.Status.IN_PROGRESS) {
            throw new ServiceProblem(CONFLICT, "Only a confirmed booking can be reassigned");
        }
    }

    private static void checkTrip(Trip trip, Assignment current) {
        if (!trip.getAssignment().getId().equals(current.getId())) {
            throw new ServiceProblem(CONFLICT, "The trip and current reservation do not match");
        }
        if (trip.getPickedUpAt() != null || (trip.getStatus() != Trip.Status.ASSIGNED
                && trip.getStatus() != Trip.Status.ON_THE_WAY && trip.getStatus() != Trip.Status.ARRIVED_PICKUP)) {
            throw new ServiceProblem(CONFLICT, "Passenger pickup has already occurred or the trip cannot be reassigned");
        }
    }

    private static void checkWindow(BookingPlan plan, Assignment current) {
        if (!current.getReservedFrom().equals(plan.pickup()) || !current.getReservedUntil().equals(plan.until())) {
            throw new ServiceProblem(CONFLICT, "The current reservation does not match the booking window");
        }
    }

    private static ServiceProblem missingTrip() {
        return new ServiceProblem(CONFLICT, "The booking has no trip");
    }

    private Account administrator(UUID id) {
        auth.requireAdmin(id);
        return accounts.findById(id).orElseThrow(() -> new AccessDeniedException("Active administrator required"));
    }

    private Booking lockBooking(UUID id) {
        return bookings.findForUpdate(id).orElseThrow(() -> new ServiceProblem(MISSING, "Booking not found"));
    }

    private Assignment current(UUID id, Assignment.Status status) {
        return assignments.findByBookingIdAndStatus(id, status)
                .orElseThrow(() -> new ServiceProblem(CONFLICT, "The booking has no current " + status + " reservation"));
    }

    private static String reason(String value) { return value == null || value.isBlank() ? null : value.strip(); }
}
