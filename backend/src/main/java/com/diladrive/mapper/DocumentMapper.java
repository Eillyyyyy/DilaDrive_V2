package com.diladrive.mapper;

import java.time.Instant;
import com.diladrive.dto.QuotationView;
import com.diladrive.dto.InvoiceView;
import com.diladrive.dto.ReceiptView;
import com.diladrive.dto.BusinessDocumentView;
import com.diladrive.repository.BusinessDocumentRepository;
import com.diladrive.dto.PurchaseOrderView;
import com.diladrive.model.Account;
import com.diladrive.model.Booking;
import com.diladrive.model.Invoice;
import com.diladrive.model.Receipt;
import com.diladrive.model.Trip;
import com.diladrive.model.Quotation;
import com.diladrive.model.PurchaseOrder;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class DocumentMapper {
    private final ObjectMapper json;
    private final String companyDetails;

    public DocumentMapper(ObjectMapper json,
                          @Value("${diladrive.documents.company-details:}") String companyDetails) {
        this.json = json;
        this.companyDetails = companyDetails;
    }

    public ObjectNode snapshot(Booking booking, Account admin) {
        var customer = booking.getCustomer();
        var snapshot = json.createObjectNode();
        snapshot.put("company", "Fadilah Transportation");
        snapshot.put("companyDetails", companyDetails);
        snapshot.put("bookingReference", booking.getReference());
        snapshot.put("customer", customer.getAccount().getFullName());
        snapshot.put("customerEmail", customer.getAccount().getEmail());
        snapshot.put("companyName", customer.getCompanyName());
        snapshot.put("companyRegistration", customer.getCompanyRegNo());
        snapshot.put("companyAddress", customer.getCompanyAddress());
        snapshot.put("pickup", booking.getPickupAddress());
        snapshot.put("dropoff", booking.getDropoffAddress());
        snapshot.put("serviceTime", BookingMapper.local(booking.getPickupAt()).toString());
        snapshot.put("vehicleCategory", booking.getCategory().getName());
        snapshot.put("issuedBy", admin.getFullName());
        return snapshot;
    }

    public QuotationView quotation(Quotation quotation) {
        return quotation(quotation, null);
    }

    public ObjectNode invoiceSnapshot(Trip trip, Account admin) {
        var snapshot = snapshot(trip.getBooking(), admin);
        snapshot.put("baseFare", trip.getBaseFare());
        snapshot.put("tollFee", trip.getTollFee());
        snapshot.put("parkingFee", trip.getParkingFee());
        snapshot.put("extraMinutes", trip.getExtraMinutes());
        snapshot.put("extraCharge", trip.getFinalFare().subtract(trip.getBaseFare())
                .subtract(trip.getTollFee()).subtract(trip.getParkingFee()));
        snapshot.put("finalFare", trip.getFinalFare());
        return snapshot;
    }

    public InvoiceView invoice(Invoice invoice) {
        var trip = invoice.getTrip();
        return new InvoiceView(invoice.getId(), trip.getId(), trip.getBooking().getId(), invoice.getNumber(),
                invoice.getAmount(), invoice.getIssuedAt(), invoice.getSnapshot());
    }

    public ReceiptView receipt(Receipt receipt) {
        return receipt(receipt, true);
    }

    public ReceiptView receipt(Receipt receipt, boolean includeRemarks) {
        var invoice = receipt.getInvoice();
        return new ReceiptView(receipt.getId(), invoice.getId(), invoice.getTrip().getBooking().getId(),
                receipt.getNumber(), receipt.getAmountReceived(), receipt.getPaymentMethod(),
                receipt.getPaymentDate(), receipt.getPaymentReference(), receipt.getIssuedBy().getId(),
                receipt.getIssuedAt(), includeRemarks ? receipt.getRemarks() : null);
    }

    public BusinessDocumentView.Summary summary(BusinessDocumentRepository.Row row) {
        return new BusinessDocumentView.Summary(BusinessDocumentView.Type.valueOf(row.getType()), row.getId(),
                row.getBookingId(), row.getBookingReference(), row.getReference(), row.getAmount(),
                row.getDocumentAt(), row.getStatus());
    }

    public PurchaseOrderView purchaseOrder(PurchaseOrder order) {
        return purchaseOrder(order, true);
    }

    public PurchaseOrderView purchaseOrder(PurchaseOrder order, boolean includeRemarks) {
        var quotation = order.getQuotation();
        return new PurchaseOrderView(order.getId(), order.getBooking().getId(),
                quotation == null ? null : quotation.getId(), order.getReference(), order.getPoDate(),
                order.getAmount(), order.getRecordedAt(), includeRemarks ? order.getRemarks() : null);
    }

    public QuotationView quotation(Quotation quotation, Instant now) {
        var status = quotation.getStatus();
        if (now != null && status == Quotation.Status.ISSUED && !now.isBefore(quotation.getValidUntil())) {
            status = Quotation.Status.EXPIRED;
        }
        return new QuotationView(quotation.getId(), quotation.getBooking().getId(), quotation.getNumber(),
                quotation.getRevision(), status, quotation.getAmount(), quotation.getValidUntil(),
                quotation.getTerms(), quotation.getIssuedAt(), quotation.getRespondedAt(),
                quotation.getRejectionReason(), quotation.getSnapshot());
    }
}
