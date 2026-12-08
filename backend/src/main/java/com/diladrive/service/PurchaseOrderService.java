package com.diladrive.service;

import java.time.Clock;
import com.diladrive.dto.BusinessDocumentView.Pdf;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import com.diladrive.dto.PurchaseOrderInput;
import com.diladrive.dto.PurchaseOrderView;
import com.diladrive.exception.ServiceProblem;
import com.diladrive.mapper.DocumentMapper;
import com.diladrive.model.Account.Role;
import com.diladrive.model.Booking;
import com.diladrive.model.Customer.CustomerType;
import com.diladrive.model.PurchaseOrder;
import com.diladrive.model.Quotation;
import com.diladrive.repository.AccountRepository;
import com.diladrive.repository.BookingRepository;
import com.diladrive.repository.PurchaseOrderRepository;
import com.diladrive.repository.QuotationRepository;
import com.diladrive.storage.PrivateFiles;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import static com.diladrive.exception.ServiceProblem.Kind.*;

@Service
public class PurchaseOrderService {
    private final ActiveAccountService accounts;
    private final AccountRepository accountRows;
    private final BookingRepository bookings;
    private final QuotationRepository quotations;
    private final PurchaseOrderRepository orders;
    private final PrivateFiles files;
    private final BookingNotifications notifications;
    private final DocumentMapper mapper;
    private final Clock clock;

    public PurchaseOrderService(ActiveAccountService accounts, AccountRepository accountRows,
                                BookingRepository bookings, QuotationRepository quotations,
                                PurchaseOrderRepository orders, PrivateFiles files,
                                BookingNotifications notifications, DocumentMapper mapper, Clock clock) {
        this.accounts = accounts;
        this.accountRows = accountRows;
        this.bookings = bookings;
        this.quotations = quotations;
        this.orders = orders;
        this.files = files;
        this.notifications = notifications;
        this.mapper = mapper;
        this.clock = clock;
    }

    @Transactional
    public PurchaseOrderView record(UUID actor, UUID bookingId, PurchaseOrderInput input, MultipartFile document) {
        accounts.requireAdmin(actor);
        var booking = bookings.findForUpdate(bookingId).orElseThrow(PurchaseOrderService::missing);
        if (booking.getCustomer().getCustomerType() != CustomerType.CORPORATE) {
            throw new ServiceProblem(INVALID, "Purchase orders are restricted to corporate bookings");
        }
        if (booking.getStatus() != Booking.Status.PENDING || orders.existsByBookingId(bookingId)) {
            throw new ServiceProblem(CONFLICT, "Booking is no longer pending or already has a purchase order");
        }
        var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
        if (input.date().isAfter(now.atZone(BookingPlan.ZONE).toLocalDate())) {
            throw new ServiceProblem(INVALID, "Purchase order date cannot be in the future");
        }
        if (input.amount().compareTo(booking.getEstimatedFare()) != 0) {
            throw new ServiceProblem(CONFLICT, "Purchase order amount does not match the booking fare");
        }
        var approved = quotations.findByBookingIdOrderByRevisionDesc(bookingId).stream()
                .filter(q -> q.getStatus() == Quotation.Status.APPROVED).findFirst().orElse(null);
        if (input.quotationId() != null && (approved == null || !approved.getId().equals(input.quotationId()))) {
            throw new ServiceProblem(CONFLICT, "Select the approved quotation for this booking");
        }
        if ((booking.getQuotationRequired() && approved == null)
                || approved != null && approved.getAmount().compareTo(input.amount()) != 0) {
            throw new ServiceProblem(CONFLICT, "An approved quotation matching the booking fare is required");
        }
        var admin = accountRows.findById(actor).orElseThrow(PurchaseOrderService::missing);
        String key = files.savePdf(document);
        var order = orders.saveAndFlush(new PurchaseOrder(booking, approved, input.reference(),
                input.date(), input.amount(), input.remarks(), key, admin, now));
        notifications.send(booking.getCustomer().getAccount(), booking, "PURCHASE_ORDER_RECORDED",
                "Purchase order recorded", order.getReference());
        return mapper.purchaseOrder(order);
    }

    @Transactional(readOnly = true)
    public PurchaseOrderView view(UUID actor, UUID id) {
        var role = documentRole(actor);
        return mapper.purchaseOrder(accessible(actor, role, id), role != Role.CUSTOMER);
    }

    @Transactional(readOnly = true)
    public Pdf download(UUID actor, UUID id) {
        var order = accessible(actor, documentRole(actor), id);
        return new Pdf(order.getReference(), files.readPdf(order.getDocumentUrl()));
    }

    private PurchaseOrder accessible(UUID actor, Role role, UUID id) {
        var order = orders.findById(id).orElseThrow(PurchaseOrderService::missing);
        if (role == Role.CUSTOMER && !order.getBooking().getCustomer().getAccount().getId().equals(actor)) throw missing();
        return order;
    }

    private Role documentRole(UUID actor) {
        return accounts.findRole(actor).filter(r -> r != Role.DRIVER)
                .orElseThrow(() -> new AccessDeniedException("Business document access required"));
    }

    private static ServiceProblem missing() { return new ServiceProblem(MISSING, "Booking or purchase order not found"); }
}
