package com.diladrive.service;

import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import com.diladrive.dto.InvoiceView;
import com.diladrive.exception.ServiceProblem;
import com.diladrive.mapper.DocumentMapper;
import com.diladrive.model.Booking;
import com.diladrive.model.Invoice;
import com.diladrive.model.Trip;
import com.diladrive.repository.AccountRepository;
import com.diladrive.repository.BookingRepository;
import com.diladrive.repository.InvoiceRepository;
import com.diladrive.repository.TripRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.diladrive.exception.ServiceProblem.Kind.*;

@Service
public class InvoiceService {
    private final ActiveAccountService accounts;
    private final AccountRepository accountRows;
    private final BookingRepository bookings;
    private final TripRepository trips;
    private final InvoiceRepository invoices;
    private final DocumentMapper mapper;
    private final BookingNotifications notifications;
    private final Clock clock;
    private final ReferenceNumbers references;

    public InvoiceService(ActiveAccountService accounts, AccountRepository accountRows, BookingRepository bookings,
                          TripRepository trips, InvoiceRepository invoices, DocumentMapper mapper,
                          BookingNotifications notifications, Clock clock, ReferenceNumbers references) {
        this.accounts = accounts;
        this.accountRows = accountRows;
        this.bookings = bookings;
        this.trips = trips;
        this.invoices = invoices;
        this.mapper = mapper;
        this.notifications = notifications;
        this.clock = clock;
        this.references = references;
    }

    @Transactional
    public InvoiceView issue(UUID actor, UUID tripId) {
        accounts.requireAdmin(actor);
        var booking = trips.findBookingId(tripId).flatMap(bookings::findForUpdate).orElseThrow(InvoiceService::missing);
        var trip = trips.findForUpdate(booking.getId()).orElseThrow(InvoiceService::missing);
        var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        if (booking.getStatus() != Booking.Status.COMPLETED || trip.getStatus() != Trip.Status.COMPLETED
                || trip.getChargesConfirmedAt() == null || now.isBefore(trip.getChargesConfirmedAt())) {
            throw new ServiceProblem(CONFLICT, "Complete the booking and trip and confirm final charges before invoicing");
        }
        if (trips.hasInvoice(tripId)) throw new ServiceProblem(CONFLICT, "The trip already has an invoice");
        var admin = accountRows.findById(actor).orElseThrow(InvoiceService::missing);
        var invoice = invoices.saveAndFlush(new Invoice(trip, references.next(ReferenceNumbers.Type.INV, now), admin, now,
                mapper.invoiceSnapshot(trip, admin)));
        notifications.send(booking.getCustomer().getAccount(), booking, "INVOICE_GENERATED", "Invoice issued",
                invoice.getNumber());
        return mapper.invoice(invoice);
    }

    private static ServiceProblem missing() { return new ServiceProblem(MISSING, "Trip not found"); }
}
