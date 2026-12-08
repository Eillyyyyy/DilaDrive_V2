package com.diladrive.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashSet;
import java.util.UUID;
import java.util.List;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.diladrive.model.Account;
import com.diladrive.model.Customer;
import com.diladrive.repository.AccountRepository;
import com.diladrive.model.Assignment;
import com.diladrive.repository.AssignmentRepository;
import com.diladrive.dto.BookingInput;
import com.diladrive.dto.BookingView;
import com.diladrive.dto.BookingPage;
import com.diladrive.util.SearchPattern;
import com.diladrive.model.Booking;
import com.diladrive.mapper.BookingMapper;
import com.diladrive.repository.BookingRepository;
import com.diladrive.repository.BookingDocumentRepository;
import com.diladrive.exception.ServiceProblem;
import com.diladrive.model.VehicleCategory;
import com.diladrive.repository.VehicleCategoryRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.diladrive.exception.ServiceProblem.Kind.*;

@Service
public class BookingService {
    private final BookingRepository bookings;
    private final BookingDocumentRepository documents;
    private final AssignmentRepository assignments;
    private final BookingEligibility eligibility;
    private final AccountRepository accounts;
    private final VehicleCategoryRepository categories;
    private final ReservationResources resources;
    private final BookingNotifications notifications;
    private final BookingMapper mapper;
    private final RoutingService routes;
    private final Clock clock;
    private final ReferenceNumbers references;
    private final int buffer;

    public BookingService(BookingRepository bookings, BookingDocumentRepository documents,
                          AssignmentRepository assignments, BookingEligibility eligibility,
                          AccountRepository accounts, VehicleCategoryRepository categories, ReservationResources resources,
                          BookingNotifications notifications, BookingMapper mapper, RoutingService routes, Clock clock,
                          ReferenceNumbers references,
                          @Value("${diladrive.scheduling.buffer-minutes}") int buffer) {
        this.bookings = bookings;
        this.documents = documents;
        this.assignments = assignments;
        this.eligibility = eligibility;
        this.accounts = accounts;
        this.categories = categories;
        this.resources = resources;
        this.notifications = notifications;
        this.mapper = mapper;
        this.routes = routes;
        this.clock = clock;
        this.references = references;
        this.buffer = buffer;
    }

    @Transactional(readOnly = true)
    public BookingView.Estimate estimate(UUID actor, BookingInput input) {
        return estimate(actor, null, input);
    }

    @Transactional(readOnly = true)
    public BookingView.Estimate estimate(UUID actor, UUID bookingId, BookingInput input) {
        var customer = eligibility.require(actor, false);
        validateCustomerOptions(customer, input);
        UUID ignore = null;
        if (bookingId != null) {
            var booking = bookings.findById(bookingId).orElseThrow(BookingService::missing);
            requireOwnedPending(booking, actor);
            ignore = held(bookingId).getId();
        }
        var plan = plan(input);
        requireOpenPickup(plan);
        var ids = new LinkedHashSet<UUID>();
        resources.candidates(plan, ignore).forEach(candidate -> ids.add(candidate.getCategoryId()));
        var available = ids.stream().map(categories::findById).flatMap(java.util.Optional::stream)
                .filter(category -> category.getRatePerKm() != null)
                .map(category -> new BookingView.Category(category.getId(), category.getName(), category.getMaxPassengers(), category.getRatePerKm(),
                        plan.fare(category.getRatePerKm()))).toList();
        return new BookingView.Estimate(plan.distance(), BookingMapper.local(plan.pickup()), BookingMapper.local(plan.end()),
                buffer, plan.luggagePoints(), available.isEmpty() ? null : available.getFirst().id(), available);
    }

    @Transactional
    public BookingView create(UUID actor, BookingInput input) {
        var customer = eligibility.require(actor, true);
        validateCustomerOptions(customer, input);
        UUID category = requestedCategory(input.categoryId());
        var plan = plan(input);
        var candidate = resources.select(plan, category, null, null);
        var vehicle = resources.lockAndCheck(candidate, null, null, category, plan, null);
        requireOpenPickup(plan);
        var details = details(input, plan, vehicle.getCategory());
        if (input.acceptedFare() != null && details.estimatedFare().compareTo(input.acceptedFare()) != 0) {
            throw new ServiceProblem(CONFLICT, "Estimated fare changed. Refresh the estimate before confirming.");
        }
        var createdAt = clock.instant().truncatedTo(ChronoUnit.MICROS);
        var booking = new Booking(references.next(ReferenceNumbers.Type.BK, createdAt), customer, createdAt);
        booking.replaceDetails(details);
        bookings.saveAndFlush(booking);
        assignments.saveAndFlush(new Assignment(booking, vehicle, plan.pickup(), plan.until()));
        notifications.admins(booking, "BOOKING_CREATED", "New booking");
        return mapper.view(booking, null);
    }

    @Transactional(readOnly = true)
    public BookingPage list(UUID actor, String reference, Booking.Status status, LocalDate from,
                            LocalDate to, int page, int size) {
        var role = viewer(actor);
        if (from != null && to != null && from.isAfter(to)) {
            throw new ServiceProblem(INVALID, "Booking date range is reversed");
        }
        var result = bookings.search(role == Account.Role.CUSTOMER ? actor : null, status, SearchPattern.contains(reference),
                from == null ? null : from.atStartOfDay(BookingPlan.ZONE).toInstant(),
                to == null ? null : to.plusDays(1).atStartOfDay(BookingPlan.ZONE).toInstant(),
                PageRequest.of(page, size, Sort.by("pickupAt", "id")));
        boolean admin = role != Account.Role.CUSTOMER;
        var visible = visibleAssignments(result.stream().map(Booking::getId).toList(), admin).stream()
                .collect(Collectors.toMap(a -> a.getBooking().getId(), Function.identity()));
        return new BookingPage(result.stream().map(b -> mapper.view(b, visible.get(b.getId()), admin)).toList(),
                page, size, result.getTotalElements());
    }

    @Transactional
    public BookingView update(UUID actor, UUID id, BookingInput.Update request) {
        var booking = lockOwnedPending(actor, id);
        var customer = eligibility.require(actor, true);
        var input = request.booking();
        validateCustomerOptions(customer, input);
        if (documents.hasDocuments(id)) {
            throw new ServiceProblem(CONFLICT, "Existing booking documents require a revision workflow before this booking can change");
        }
        var hold = held(id);
        UUID category = requestedCategory(input.categoryId());
        var plan = plan(input);
        var candidate = resources.select(plan, category, null, hold.getId());
        var vehicle = resources.lockAndCheck(candidate, hold.getDriver().getAccountId(), hold.getVehicle().getId(),
                category, plan, hold.getId());
        requireOpenPickup(plan);
        var details = details(input, plan, vehicle.getCategory());
        if (request.acceptance() != null || !booking.getCategory().getId().equals(category)
                || booking.getEstimatedFare().compareTo(details.estimatedFare()) != 0) {
            var acceptance = request.acceptance();
            if (acceptance == null || !category.equals(acceptance.categoryId())
                    || details.estimatedFare().compareTo(acceptance.estimatedFare()) != 0) {
                throw new ServiceProblem(CONFLICT, "Accept the updated category and estimated fare before changing this booking");
            }
        }
        hold.release();
        assignments.saveAndFlush(hold);
        booking.replaceDetails(details);
        assignments.saveAndFlush(new Assignment(booking, vehicle, plan.pickup(), plan.until()));
        notifications.admins(booking, "BOOKING_UPDATED", "Booking updated");
        return mapper.view(booking, null);
    }

    private Booking lockOwnedPending(UUID actor, UUID id) {
        if (viewer(actor) != Account.Role.CUSTOMER) {
            throw new AccessDeniedException("Only the owner may change a booking");
        }
        var booking = bookings.findForUpdate(id).orElseThrow(BookingService::missing);
        requireOwnedPending(booking, actor);
        return booking;
    }

    private static void requireOwnedPending(Booking booking, UUID actor) {
        if (!booking.getCustomer().getAccount().getId().equals(actor)) throw missing();
        if (booking.getStatus() != Booking.Status.PENDING) {
            throw new ServiceProblem(CONFLICT, "Only pending bookings can be changed");
        }
    }

    @Transactional
    public BookingView cancel(UUID actor, UUID id) {
        var booking = lockOwnedPending(actor, id);
        held(id).release();
        booking.cancel();
        notifications.admins(booking, "BOOKING_CANCELLED", "Booking cancelled");
        return mapper.view(booking, null);
    }

    private Assignment held(UUID id) {
        return assignments.findByBookingIdAndStatus(id, Assignment.Status.HELD)
                .orElseThrow(() -> new ServiceProblem(CONFLICT, "Booking has no held reservation"));
    }

    @Transactional(readOnly = true)
    public BookingView view(UUID actor, UUID id) {
        var role = viewer(actor);
        var booking = bookings.findById(id).orElseThrow(BookingService::missing);
        if (role == Account.Role.CUSTOMER && !booking.getCustomer().getAccount().getId().equals(actor)) throw missing();
        boolean admin = role != Account.Role.CUSTOMER;
        return mapper.view(booking, visibleAssignments(List.of(id), admin).stream().findFirst().orElse(null), admin);
    }

    private List<Assignment> visibleAssignments(List<UUID> ids, boolean admin) {
        if (ids.isEmpty()) return List.of();
        var statuses = admin ? List.of(Assignment.Status.HELD, Assignment.Status.CONFIRMED, Assignment.Status.COMPLETED)
                : List.of(Assignment.Status.CONFIRMED, Assignment.Status.COMPLETED);
        return assignments.findByBookingIdInAndStatusIn(ids, statuses);
    }

    private Account.Role viewer(UUID actor) {
        var role = accounts.findRoleByIdAndStatus(actor, Account.Status.ACTIVE)
                .orElseThrow(() -> new AccessDeniedException("Active account required"));
        if (role == Account.Role.DRIVER) throw new AccessDeniedException("Booking access is not permitted");
        return role;
    }

    private static ServiceProblem missing() {
        return new ServiceProblem(MISSING, "Booking not found");
    }

    private static void validateCustomerOptions(Customer customer, BookingInput input) {
        if (input.purchaseOrderRequired() && customer.getCustomerType() != Customer.CustomerType.CORPORATE) {
            throw new ServiceProblem(INVALID, "Purchase orders are available only to corporate customers");
        }
    }

    private UUID requestedCategory(UUID id) {
        if (id == null) throw new ServiceProblem(INVALID, "Select a vehicle category");
        // Keep prevalidation from loading an entity whose rate might change before the vehicle lock.
        var category = categories.findRateCheck(id).orElseThrow(() -> new ServiceProblem(INVALID, "Vehicle category does not exist"));
        if (category.getRatePerKm() == null) throw new ServiceProblem(CONFLICT, "The selected category has no configured rate");
        return id;
    }

    private BookingPlan plan(BookingInput input) {
        var time = input.pickupAt();
        if (time.getMinute() % 30 != 0 || time.getSecond() != 0 || time.getNano() != 0) {
            throw new ServiceProblem(INVALID, "Pickup must be on a 30-minute slot");
        }
        var pickup = time.atZone(BookingPlan.ZONE).toInstant();
        if (pickup.isBefore(clock.instant())) throw new ServiceProblem(INVALID, "Pickup must not be in the past");
        var route = routes.route(coordinates(input.pickup()), coordinates(input.dropoff()));
        if (route == null || route.distanceKm() == null || route.duration() == null
                || route.duration().compareTo(java.time.Duration.ofMillis(1)) < 0) {
            throw new ServiceProblem(UNAVAILABLE, "Trusted routing did not return a usable route");
        }
        BigDecimal distance = route.distanceKm().setScale(2, RoundingMode.HALF_UP);
        if (distance.signum() <= 0 || distance.precision() > 12) {
            throw new ServiceProblem(UNAVAILABLE, "Trusted routing did not return a usable distance");
        }
        if (input.flight() != null && !route.airportRelated()) {
            throw new ServiceProblem(INVALID, "Flight details require an airport-related route");
        }
        var end = pickup.plus(route.duration()).truncatedTo(ChronoUnit.MICROS);
        return new BookingPlan(pickup, end, end.plus(buffer, ChronoUnit.MINUTES), buffer, distance,
                input.passengers(), input.luggage().points());
    }

    private static RoutingService.Coordinates coordinates(BookingInput.Location place) {
        return new RoutingService.Coordinates(place.latitude(), place.longitude());
    }

    private void requireOpenPickup(BookingPlan plan) {
        if (plan.pickup().isBefore(clock.instant())) {
            throw new ServiceProblem(CONFLICT, "The pickup slot passed while checking availability. Select a new pickup time");
        }
    }

    private static Booking.Details details(BookingInput input, BookingPlan plan, VehicleCategory category) {
        var rate = category.getRatePerKm();
        if (rate == null) throw new ServiceProblem(CONFLICT, "The selected category has no configured rate");
        return new Booking.Details(category, input.pickup().address().strip(), input.pickup().latitude(), input.pickup().longitude(),
                input.dropoff().address().strip(), input.dropoff().latitude(), input.dropoff().longitude(), plan.pickup(),
                plan.end(), plan.bufferMinutes(), input.passengers(), input.luggage().small(), input.luggage().medium(),
                input.luggage().large(), input.specialRequest(), input.flight() == null ? null : input.flight().number().strip(),
                input.flight() == null ? null : input.flight().at().atZone(BookingPlan.ZONE).toInstant(), plan.distance(),
                rate, category.getExtraHourRate(), plan.fare(rate), input.quotationRequired(), input.purchaseOrderRequired());
    }
}
