package com.diladrive.service;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import com.diladrive.dto.BusinessDocumentView.*;
import com.diladrive.exception.ServiceProblem;
import com.diladrive.mapper.DocumentMapper;
import com.diladrive.model.Account.Role;
import com.diladrive.model.Booking;
import com.diladrive.model.Invoice;
import com.diladrive.model.Receipt;
import com.diladrive.repository.BusinessDocumentRepository;
import com.diladrive.repository.InvoiceRepository;
import com.diladrive.repository.ReceiptRepository;
import com.diladrive.storage.DocumentPdf;
import com.diladrive.util.SearchPattern;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.diladrive.exception.ServiceProblem.Kind.*;

@Service
public class BusinessDocumentService {
    private final ActiveAccountService accounts;
    private final QuotationService quotations;
    private final PurchaseOrderService orders;
    private final InvoiceRepository invoices;
    private final ReceiptRepository receipts;
    private final BusinessDocumentRepository documents;
    private final DocumentMapper mapper;
    private final DocumentPdf pdf;
    private final ObjectMapper json;
    private final Clock clock;

    public BusinessDocumentService(ActiveAccountService accounts, QuotationService quotations, PurchaseOrderService orders,
                                   InvoiceRepository invoices, ReceiptRepository receipts, BusinessDocumentRepository documents,
                                   DocumentMapper mapper, DocumentPdf pdf, ObjectMapper json, Clock clock) {
        this.accounts = accounts;
        this.quotations = quotations;
        this.orders = orders;
        this.invoices = invoices;
        this.receipts = receipts;
        this.documents = documents;
        this.mapper = mapper;
        this.pdf = pdf;
        this.json = json;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Page list(UUID actor, Type type, String reference, String documentReference,
                     UUID bookingId, LocalDate from, LocalDate to, int page, int size) {
        boolean customer = role(actor) == Role.CUSTOMER;
        if (from != null && to != null && from.isAfter(to)) throw new ServiceProblem(INVALID, "Document date range is reversed");
        var rows = documents.search(customer ? actor : null, customer, type == null ? null : type.name(),
                SearchPattern.contains(reference), SearchPattern.contains(documentReference), bookingId,
                boundary(from), to == null ? null : boundary(to.plusDays(1)),
                clock.instant(), PageRequest.of(page, size));
        return new Page(rows.stream().map(mapper::summary).toList(), page, size, rows.getTotalElements());
    }

    @Transactional(readOnly = true)
    public Detail detail(UUID actor, Type type, UUID id) {
        var role = role(actor);
        var view = switch (type) {
            case QUOTATION -> quotations.view(actor, id);
            case PURCHASE_ORDER -> orders.view(actor, id);
            case INVOICE -> mapper.invoice(invoice(actor, role, id));
            case RECEIPT -> mapper.receipt(receipt(actor, role, id), role != Role.CUSTOMER);
        };
        return new Detail(type, json.valueToTree(view));
    }

    @Transactional(readOnly = true)
    public Pdf pdf(UUID actor, Type type, UUID id) {
        var role = role(actor);
        return switch (type) {
            case QUOTATION -> {
                var quotation = quotations.view(actor, id);
                if (quotation.snapshot() == null || quotation.issuedAt() == null) {
                    throw new ServiceProblem(CONFLICT, "Issue the quotation before requesting its PDF");
                }
                yield new Pdf(quotation.number(), pdf.quotation(quotation));
            }
            case PURCHASE_ORDER -> orders.download(actor, id);
            case INVOICE -> {
                var invoice = mapper.invoice(invoice(actor, role, id));
                yield new Pdf(invoice.number(), pdf.invoice(invoice));
            }
            case RECEIPT -> {
                var receipt = receipt(actor, role, id);
                yield new Pdf(receipt.getNumber(),
                        pdf.receipt(mapper.receipt(receipt, false), mapper.invoice(receipt.getInvoice()),
                                receipt.getIssuedBy().getFullName()));
            }
        };
    }

    private Invoice invoice(UUID actor, Role role, UUID id) {
        var invoice = invoices.findById(id).orElseThrow(BusinessDocumentService::missing);
        requireOwnership(actor, role, invoice.getTrip().getBooking());
        return invoice;
    }

    private Receipt receipt(UUID actor, Role role, UUID id) {
        var receipt = receipts.findById(id).orElseThrow(BusinessDocumentService::missing);
        requireOwnership(actor, role, receipt.getInvoice().getTrip().getBooking());
        return receipt;
    }

    private Role role(UUID actor) {
        return accounts.findRole(actor).filter(role -> role != Role.DRIVER)
                .orElseThrow(() -> new AccessDeniedException("Business document access required"));
    }

    private static void requireOwnership(UUID actor, Role role, Booking booking) {
        if (role == Role.CUSTOMER && !actor.equals(booking.getCustomer().getAccount().getId())) throw missing();
    }

    private static Instant boundary(LocalDate date) {
        return date == null ? null : date.atStartOfDay(BookingPlan.ZONE).toInstant();
    }

    private static ServiceProblem missing() { return new ServiceProblem(MISSING, "Business document not found"); }
}
