package com.diladrive.service;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import com.diladrive.dto.QuotationInput;
import com.diladrive.dto.QuotationView;
import com.diladrive.exception.ServiceProblem;
import com.diladrive.mapper.DocumentMapper;
import com.diladrive.model.Account;
import com.diladrive.model.Booking;
import com.diladrive.model.Account.Role;
import com.diladrive.model.Quotation;
import com.diladrive.repository.AccountRepository;
import com.diladrive.repository.BookingRepository;
import com.diladrive.repository.QuotationRepository;
import org.springframework.stereotype.Service;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Transactional;

import static com.diladrive.exception.ServiceProblem.Kind.*;
import static com.diladrive.model.Quotation.Status.*;

@Service
public class QuotationService {
    private final ActiveAccountService accounts;
    private final AccountRepository accountRows;
    private final BookingRepository bookings;
    private final QuotationRepository quotations;
    private final DocumentMapper mapper;
    private final BookingNotifications notifications;
    private final Clock clock;
    private final ReferenceNumbers references;

    public QuotationService(ActiveAccountService accounts, AccountRepository accountRows,
                            BookingRepository bookings, QuotationRepository quotations, DocumentMapper mapper,
                            BookingNotifications notifications, Clock clock, ReferenceNumbers references) {
        this.accounts = accounts;
        this.accountRows = accountRows;
        this.bookings = bookings;
        this.quotations = quotations;
        this.mapper = mapper;
        this.notifications = notifications;
        this.clock = clock;
        this.references = references;
    }

    @Transactional
    public QuotationView draft(UUID actor, UUID bookingId, QuotationInput input) {
        accounts.requireAdmin(actor);
        var booking = lockPending(bookingId);
        var createdAt = now();
        var validity = validity(input, createdAt);
        var history = quotations.findByBookingIdOrderByRevisionDesc(bookingId);
        if (!history.isEmpty()) {
            var previous = history.getFirst();
            switch (previous.getStatus()) {
                case DRAFT, APPROVED -> throw new ServiceProblem(CONFLICT, "Booking has a draft or approved quotation");
                case ISSUED -> {
                    if (createdAt.isBefore(previous.getValidUntil())) previous.supersede();
                    else previous.expire();
                    quotations.flush();
                }
                default -> { }
            }
        }
        int revision = history.isEmpty() ? 1 : history.getFirst().getRevision() + 1;
        var number = references.quotation(history.isEmpty() ? null : history.getFirst().getNumber(),
                revision, createdAt);
        return mapper.quotation(quotations.save(new Quotation(booking, number,
                revision, validity, input.terms())));
    }

    @Transactional
    public QuotationView update(UUID actor, UUID id, QuotationInput input) {
        accounts.requireAdmin(actor);
        var quotation = lockQuotation(id);
        requireDraft(quotation);
        quotation.updateDraft(validity(input, now()), input.terms());
        return mapper.quotation(quotation);
    }

    @Transactional
    public QuotationView issue(UUID actor, UUID id) {
        accounts.requireAdmin(actor);
        var quotation = lockQuotation(id);
        requireDraft(quotation);
        var now = now();
        if (!now.isBefore(quotation.getValidUntil())) throw new ServiceProblem(CONFLICT, "Draft validity has elapsed");
        var booking = quotation.getBooking();
        if (quotation.getAmount().compareTo(booking.getEstimatedFare()) != 0) {
            throw new ServiceProblem(CONFLICT, "Quotation amount does not match the booking fare");
        }
        var admin = accountRows.findById(actor).orElseThrow(QuotationService::missing);
        quotation.issue(admin, now, mapper.snapshot(booking, admin));
        notifications.send(booking.getCustomer().getAccount(), booking, "QUOTATION_ISSUED", "Quotation issued",
                quotation.getNumber());
        return mapper.quotation(quotation);
    }

    @Transactional(readOnly = true)
    public List<QuotationView> list(UUID actor, UUID bookingId) {
        var role = documentRole(actor);
        var booking = bookings.findById(bookingId).orElseThrow(QuotationService::missing);
        if (role == Role.CUSTOMER && !owns(actor, booking)) throw missing();
        var now = now();
        return quotations.findByBookingIdOrderByRevisionDesc(bookingId).stream()
                .filter(q -> role != Role.CUSTOMER || q.getStatus() != DRAFT)
                .map(q -> mapper.quotation(q, now)).toList();
    }

    @Transactional(readOnly = true)
    public QuotationView view(UUID actor, UUID id) {
        var role = documentRole(actor);
        var quotation = quotations.findById(id).orElseThrow(QuotationService::missing);
        if (role == Role.CUSTOMER && (!owns(actor, quotation.getBooking()) || quotation.getStatus() == DRAFT)) {
            throw missing();
        }
        return mapper.quotation(quotation, now());
    }

    @Transactional
    public QuotationView respond(UUID actor, UUID id, QuotationInput.Response input) {
        if (documentRole(actor) != Role.CUSTOMER) throw new AccessDeniedException("Customer access required");
        var bookingId = quotations.findBookingId(id).orElseThrow(QuotationService::missing);
        var booking = bookings.findForUpdate(bookingId).orElseThrow(QuotationService::missing);
        if (!owns(actor, booking)) throw missing();
        var customerAccount = accountRows.findForUpdate(actor).orElseThrow(QuotationService::missing);
        if (customerAccount.getStatus() != Account.Status.ACTIVE || customerAccount.getRole() != Role.CUSTOMER) {
            throw new AccessDeniedException("Active customer account required");
        }
        var quotation = quotations.findById(id).orElseThrow(QuotationService::missing);
        var now = now();
        if (booking.getStatus() != Booking.Status.PENDING || quotation.getStatus() != ISSUED
                || !now.isBefore(quotation.getValidUntil()) || now.isBefore(quotation.getIssuedAt())
                || quotation.getAmount().compareTo(booking.getEstimatedFare()) != 0) {
            throw new ServiceProblem(CONFLICT, "Quotation is no longer available for response");
        }
        boolean approved = input.decision() == QuotationInput.Decision.APPROVE;
        String reason = input.rejectionReason();
        if ((!approved && (reason == null || reason.isBlank())) || (approved && reason != null)) {
            throw new ServiceProblem(INVALID, "Provide a reason only when rejecting a quotation");
        }
        quotation.respond(approved, now, approved ? null : reason.strip());
        notifications.admins(booking, approved ? "QUOTATION_APPROVED" : "QUOTATION_REJECTED",
                approved ? "Quotation approved" : "Quotation rejected", quotation.getNumber());
        return mapper.quotation(quotation);
    }

    private Role documentRole(UUID actor) {
        return accounts.findRole(actor).filter(role -> role != Role.DRIVER)
                .orElseThrow(() -> new AccessDeniedException("Business document access required"));
    }

    private static boolean owns(UUID actor, Booking booking) {
        return actor.equals(booking.getCustomer().getAccount().getId());
    }

    private Quotation lockQuotation(UUID id) {
        lockPending(quotations.findBookingId(id).orElseThrow(QuotationService::missing));
        return quotations.findById(id).orElseThrow(QuotationService::missing);
    }

    private Booking lockPending(UUID id) {
        var booking = bookings.findForUpdate(id).orElseThrow(QuotationService::missing);
        if (booking.getStatus() != Booking.Status.PENDING) throw new ServiceProblem(CONFLICT, "Booking is no longer pending");
        return booking;
    }

    private static void requireDraft(Quotation quotation) {
        if (quotation.getStatus() != DRAFT) throw new ServiceProblem(CONFLICT, "Quotation is no longer a draft");
    }

    private static Instant validity(QuotationInput input, Instant now) {
        var until = input.validUntil().truncatedTo(ChronoUnit.MICROS);
        if (!now.isBefore(until)) throw new ServiceProblem(INVALID, "Quotation validity must be in the future");
        return until;
    }

    private Instant now() { return clock.instant().truncatedTo(ChronoUnit.MICROS); }

    private static ServiceProblem missing() { return new ServiceProblem(MISSING, "Booking or quotation not found"); }
}
