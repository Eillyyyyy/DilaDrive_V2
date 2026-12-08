package com.diladrive.service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.time.temporal.ChronoUnit;
import java.math.BigDecimal;
import java.math.RoundingMode;
import com.diladrive.dto.TripInput;
import com.diladrive.dto.TripView;
import com.diladrive.exception.ServiceProblem;
import com.diladrive.mapper.TripMapper;
import com.diladrive.mapper.BookingMapper;
import com.diladrive.model.Account.Role;
import com.diladrive.model.Account;
import com.diladrive.model.Assignment;
import com.diladrive.model.Booking;
import com.diladrive.model.Trip;
import com.diladrive.repository.AssignmentRepository;
import com.diladrive.repository.AccountRepository;
import com.diladrive.repository.BookingRepository;
import com.diladrive.repository.VehicleRepository;
import com.diladrive.repository.TripRepository;
import com.diladrive.storage.PrivateFiles;
import com.diladrive.exception.FileProblem;
import com.diladrive.util.SearchPattern;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import static com.diladrive.exception.ServiceProblem.Kind.*;

@Service
public class TripService {
    private final TripRepository trips;
    private final AssignmentRepository assignments;
    private final ActiveAccountService accounts;
    private final TripMapper mapper;
    private final Clock clock;
    private final BookingRepository bookings;
    private final AccountRepository accountRows;
    private final VehicleRepository vehicles;
    private final BookingNotifications notifications;
    private final PrivateFiles files;

    public TripService(TripRepository trips, AssignmentRepository assignments, ActiveAccountService accounts,
                       TripMapper mapper, Clock clock, BookingRepository bookings, AccountRepository accountRows,
                       VehicleRepository vehicles, BookingNotifications notifications, PrivateFiles files) {
        this.trips = trips;
        this.assignments = assignments;
        this.accounts = accounts;
        this.mapper = mapper;
        this.clock = clock;
        this.bookings = bookings;
        this.accountRows = accountRows;
        this.vehicles = vehicles;
        this.notifications = notifications;
        this.files = files;
    }

    @Transactional(readOnly = true)
    public TripView.Page list(UUID actor, Trip.Status status, TripView.Scope scope, LocalDate from, LocalDate to,
                              String reference, UUID bookingId, int page, int size) {
        var role = role(actor);
        if (scope != null && role != Role.DRIVER) throw new AccessDeniedException("Driver scope is restricted to drivers");
        if (from != null && to != null && from.isAfter(to)) throw new ServiceProblem(INVALID,"Trip date range is reversed");
        Instant now = clock.instant();
        LocalDate today = now.atZone(BookingPlan.ZONE).toLocalDate();
        boolean todayScope = scope == TripView.Scope.TODAY;
        var result = trips.search(role == Role.CUSTOMER ? actor : null, role == Role.DRIVER ? actor : null,
                status, SearchPattern.contains(reference), bookingId, boundary(from), boundary(to == null ? null : to.plusDays(1)),
                todayScope ? boundary(today) : scope == TripView.Scope.UPCOMING ? now : null,
                todayScope ? boundary(today.plusDays(1)) : null,
                scope == TripView.Scope.ACTIVE || scope == TripView.Scope.UPCOMING, scope == TripView.Scope.COMPLETED,
                PageRequest.of(page, size, Sort.by("booking.pickupAt", "id")));
        return new TripView.Page(result.stream().map(t -> mapper.view(t,role,List.of())).toList(),
                page,size,result.getTotalElements());
    }

    @Transactional(readOnly = true)
    public TripView view(UUID actor, UUID id) {
        var role = role(actor);
        var trip = accessible(actor, role, id);
        return mapper.view(trip, role, admin(role) ? assignments.findByBookingIdOrderByReservedFromAscIdAsc(trip.getBooking().getId()) : List.of());
    }

    @Transactional
    public TripView advance(UUID actor, UUID id, Trip.Status next) {
        var trip = lockDriverTrip(actor, id);
        var booking = trip.getBooking();
        var assignment = trip.getAssignment();
        Trip.Status state = trip.getStatus();
        if (state == Trip.Status.COMPLETED || next.ordinal() != state.ordinal() + 1) {
            throw new ServiceProblem(CONFLICT, "Trip milestones must be recorded in order");
        }
        requireWorkingAssignment(trip);
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        if (trip.lastMilestone() == null || now.isBefore(trip.lastMilestone())
                || assignment.getAssignedAt() == null || now.isBefore(assignment.getAssignedAt())) {
            throw new ServiceProblem(CONFLICT, "The milestone time must follow the assignment and prior milestone");
        }
        if (next == Trip.Status.COMPLETED) {
            verifyProof(trip, now);
            booking.completeTrip();
            assignment.complete();
        } else if (next == Trip.Status.ON_THE_WAY) {
            if (assignments.hasOverrun(assignment.getVehicle().getId(), actor, assignment.getId(), now)) {
                throw new ServiceProblem(CONFLICT, "An earlier unfinished trip is still using this driver or vehicle");
            }
            booking.startTrip();
        }
        trip.recordMilestone(next, now);
        String title = switch (next) {
            case ON_THE_WAY -> "Driver on the way";
            case ARRIVED_PICKUP -> "Driver arrived at pickup";
            case PICKED_UP -> "Passenger picked up";
            case ARRIVED_DESTINATION -> "Driver arrived at destination";
            case COMPLETED -> "Trip completed";
            case ASSIGNED -> throw new IllegalStateException("Unexpected initial status");
        };
        notifications.sendTrip(booking.getCustomer().getAccount(), booking, id, "TRIP_" + next.name(), title);
        return mapper.view(trip, Role.DRIVER, List.of());
    }

    @Transactional
    public TripView uploadProof(UUID actor, UUID id, MultipartFile image) {
        var trip = lockDriverTrip(actor,id);
        if (trip.getStatus() != Trip.Status.ARRIVED_DESTINATION) {
            throw new ServiceProblem(CONFLICT, "Proof can only be uploaded after arrival at the destination and before completion");
        }
        requireWorkingAssignment(trip);
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        if (trip.getArrivedDestinationAt() == null || now.isBefore(trip.getArrivedDestinationAt())
                || trip.getProofUploadedAt() != null && now.isBefore(trip.getProofUploadedAt())) {
            throw new ServiceProblem(CONFLICT, "Proof upload time must follow arrival and any previous upload");
        }
        String previous = trip.getProofKey();
        trip.replaceProof(files.saveImage(image), now);
        files.removeAfterCommit(previous);
        trips.saveAndFlush(trip);
        return mapper.view(trip, Role.DRIVER, List.of());
    }

    @Transactional(readOnly = true)
    public PrivateFiles.Image proof(UUID actor, UUID id) {
        var role = role(actor);
        if (role == Role.CUSTOMER) throw new AccessDeniedException("Proof access is restricted to administrators and the assigned driver");
        var trip = accessible(actor,role,id);
        return files.readImage(trip.getProofKey());
    }

    @Transactional(readOnly = true)
    public TripView.Charges previewCharges(UUID actor, UUID id, TripInput.Charges input) {
        accounts.requireAdmin(actor);
        return calculateCharges(trips.findById(id).orElseThrow(TripService::missing),input);
    }

    @Transactional
    public TripView.Charges confirmCharges(UUID actor, UUID id, TripInput.Charges input) {
        accounts.requireAdmin(actor);
        var booking = lockBooking(id);
        var trip = trips.findForUpdate(booking.getId()).orElseThrow(TripService::missing);
        if (trips.hasInvoice(id)) {
            throw new ServiceProblem(CONFLICT, "An existing invoice protects these trip charges");
        }
        if (trip.getChargesConfirmedAt() != null) {
            throw new ServiceProblem(CONFLICT, "Trip charges have already been confirmed");
        }
        var charges = calculateCharges(trip,input);
        var admin = accountRows.findById(actor).orElseThrow(TripService::missing);
        Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        if (trip.getCompletedAt() == null || now.isBefore(trip.getCompletedAt())) {
            throw new ServiceProblem(CONFLICT, "Charges cannot be confirmed before completion");
        }
        trip.confirmCharges(charges.baseFare(),charges.tollFee(),charges.parkingFee(),charges.extraMinutes(),
                charges.extraHourRate(),charges.finalFare(),admin,now);
        notifications.sendTrip(booking.getCustomer().getAccount(), booking, id, "TRIP_CHARGES_CONFIRMED", "Trip charges confirmed");
        return new TripView.Charges(charges.baseFare(),charges.tollFee(),charges.parkingFee(),charges.extraMinutes(),
                charges.extraHourRate(),charges.extraCharge(),charges.finalFare(),actor,BookingMapper.local(now));
    }

    private static TripView.Charges calculateCharges(Trip trip, TripInput.Charges input) {
        if (trip.getStatus() != Trip.Status.COMPLETED) throw new ServiceProblem(CONFLICT,"Complete the trip before calculating final charges");
        var booking = trip.getBooking();
        BigDecimal base = booking.getEstimatedFare();
        BigDecimal rate = booking.getExtraHourRateSnapshot();
        BigDecimal toll = money(input.tollFee());
        BigDecimal parking = money(input.parkingFee());
        BigDecimal extra = rate.multiply(BigDecimal.valueOf(input.extraMinutes()))
                .divide(BigDecimal.valueOf(60),2,RoundingMode.HALF_UP);
        BigDecimal total = base.add(toll).add(parking).add(extra).setScale(2,RoundingMode.HALF_UP);
        if (total.precision() > 12) throw new ServiceProblem(INVALID,"Final fare exceeds the supported monetary range");
        return new TripView.Charges(base,toll,parking,input.extraMinutes(),rate,extra,total,null,null);
    }

    private static BigDecimal money(BigDecimal amount) {
        return amount.compareTo(new BigDecimal("0.005")) < 0
                ? BigDecimal.ZERO.setScale(2) : amount.setScale(2,RoundingMode.HALF_UP);
    }

    private Trip lockDriverTrip(UUID actor, UUID id) {
        if (role(actor) != Role.DRIVER) throw new AccessDeniedException("Only the assigned driver can change the trip");
        var booking = lockBooking(id);
        var current = assignments.findByBookingIdAndStatus(booking.getId(), Assignment.Status.CONFIRMED);
        if (current.isPresent()) {
            var assignment = current.get();
            if (!assignment.getDriver().getAccountId().equals(actor)) throw new AccessDeniedException("Driver is not assigned");
            var driver = accountRows.findForUpdate(actor).orElseThrow(TripService::missing);
            if (driver.getRole() != Role.DRIVER || driver.getStatus() != Account.Status.ACTIVE) {
                throw new AccessDeniedException("Active driver required");
            }
            vehicles.findForUpdate(assignment.getVehicle().getId()).orElseThrow(TripService::missing);
        }
        var trip = trips.findForUpdate(booking.getId()).orElseThrow(TripService::missing);
        if (!trip.getAssignment().getDriver().getAccountId().equals(actor)) throw new AccessDeniedException("Driver is not assigned");
        if (current.isPresent() && !trip.getAssignment().getId().equals(current.get().getId())) {
            throw new ServiceProblem(CONFLICT, "The trip and confirmed assignment do not match");
        }
        return trip;
    }

    private Booking lockBooking(UUID trip) {
        return trips.findBookingId(trip).flatMap(bookings::findForUpdate).orElseThrow(TripService::missing);
    }

    private static void requireWorkingAssignment(Trip trip) {
        Booking.Status expected = trip.getStatus() == Trip.Status.ASSIGNED ? Booking.Status.ASSIGNED : Booking.Status.IN_PROGRESS;
        if (trip.getAssignment().getStatus() != Assignment.Status.CONFIRMED || trip.getBooking().getStatus() != expected) {
            throw new ServiceProblem(CONFLICT, "Trip, booking and assignment states do not match");
        }
    }

    private void verifyProof(Trip trip, Instant now) {
        if (trip.getProofKey() == null || trip.getProofUploadedAt() == null
                || trip.getProofUploadedAt().isBefore(trip.getArrivedDestinationAt())
                || now.isBefore(trip.getProofUploadedAt())) {
            throw new ServiceProblem(CONFLICT, "Valid proof of service is required before completion");
        }
        try {
            files.readImage(trip.getProofKey());
        } catch (FileProblem exception) {
            throw new ServiceProblem(CONFLICT, "Valid proof of service is required before completion");
        }
    }

    private Trip accessible(UUID actor, Role role, UUID id) {
        var trip = trips.findById(id).orElseThrow(TripService::missing);
        if (role == Role.CUSTOMER && !trip.getBooking().getCustomer().getAccount().getId().equals(actor)
                || role == Role.DRIVER && !trip.getAssignment().getDriver().getAccountId().equals(actor)) throw missing();
        return trip;
    }

    private Role role(UUID actor) {
        return accounts.findRole(actor).orElseThrow(() -> new AccessDeniedException("Active account required"));
    }

    private static boolean admin(Role role) { return role == Role.ADMIN || role == Role.SUPER_ADMIN; }
    private static Instant boundary(LocalDate date) { return date == null ? null : date.atStartOfDay(BookingPlan.ZONE).toInstant(); }
    private static ServiceProblem missing() { return new ServiceProblem(MISSING, "Trip not found"); }
}
