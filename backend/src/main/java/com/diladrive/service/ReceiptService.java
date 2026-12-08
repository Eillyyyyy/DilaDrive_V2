package com.diladrive.service;

import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import com.diladrive.dto.ReceiptInput;
import com.diladrive.dto.ReceiptView;
import com.diladrive.exception.ServiceProblem;
import com.diladrive.mapper.DocumentMapper;
import com.diladrive.model.Receipt;
import com.diladrive.repository.AccountRepository;
import com.diladrive.repository.BookingRepository;
import com.diladrive.repository.InvoiceRepository;
import com.diladrive.repository.ReceiptRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.diladrive.exception.ServiceProblem.Kind.*;

@Service
public class ReceiptService {
    private final ActiveAccountService accounts;
    private final AccountRepository accountRows;
    private final BookingRepository bookings;
    private final InvoiceRepository invoices;
    private final ReceiptRepository receipts;
    private final DocumentMapper mapper;
    private final BookingNotifications notifications;
    private final Clock clock;
    private final ReferenceNumbers references;

    public ReceiptService(ActiveAccountService accounts, AccountRepository accountRows, BookingRepository bookings,
                          InvoiceRepository invoices, ReceiptRepository receipts, DocumentMapper mapper,
                          BookingNotifications notifications, Clock clock, ReferenceNumbers references) {
        this.accounts = accounts;
        this.accountRows = accountRows;
        this.bookings = bookings;
        this.invoices = invoices;
        this.receipts = receipts;
        this.mapper = mapper;
        this.notifications = notifications;
        this.clock = clock;
        this.references = references;
    }

    @Transactional
    public ReceiptView issue(UUID actor, UUID invoiceId, ReceiptInput input) {
        accounts.requireAdmin(actor);
        var booking = invoices.findBookingId(invoiceId).flatMap(bookings::findForUpdate).orElseThrow(ReceiptService::missing);
        var invoice = invoices.findById(invoiceId).orElseThrow(ReceiptService::missing);
        if (receipts.existsByInvoiceId(invoiceId)) throw new ServiceProblem(CONFLICT, "The invoice already has a receipt");
        if (input.amountReceived().compareTo(invoice.getAmount()) != 0) {
            throw new ServiceProblem(INVALID, "The amount received must equal the full invoice amount");
        }
        var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        var paidAt = input.paymentDate().truncatedTo(ChronoUnit.MICROS);
        if (paidAt.isAfter(now)) throw new ServiceProblem(INVALID, "Payment date cannot be in the future");
        if (now.isBefore(invoice.getIssuedAt())) throw new ServiceProblem(CONFLICT, "Receipt issuance precedes the invoice");
        var admin = accountRows.findById(actor).orElseThrow(ReceiptService::missing);
        var receipt = receipts.saveAndFlush(new Receipt(invoice, references.next(ReferenceNumbers.Type.RCT, now),
                input.paymentMethod().strip(), paidAt, input.paymentReference(), admin, now, input.remarks()));
        notifications.send(booking.getCustomer().getAccount(), booking, "RECEIPT_GENERATED", "Receipt issued",
                receipt.getNumber());
        return mapper.receipt(receipt);
    }

    private static ServiceProblem missing() { return new ServiceProblem(MISSING, "Invoice not found"); }
}
