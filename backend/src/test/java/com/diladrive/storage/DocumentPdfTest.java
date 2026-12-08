package com.diladrive.storage;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import com.diladrive.dto.InvoiceView;
import com.diladrive.dto.QuotationView;
import com.diladrive.dto.ReceiptView;
import com.diladrive.model.Quotation.Status;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class DocumentPdfTest {
    private static final Instant ISSUED = Instant.parse("2026-12-08T06:49:00Z");
    private static final BigDecimal FARE = new BigDecimal("77.96");

    @Test
    void quotationUsesLetterheadAndKeepsLongTermsAcrossPages() throws Exception {
        var quote = new QuotationView(UUID.randomUUID(), UUID.randomUUID(), "QT-26-0001", 1,
                Status.ISSUED, FARE, ISSUED.plusSeconds(86400),
                "A long term to verify continuation. ".repeat(220) + "Last term.", ISSUED, null, null, snapshot());
        try (var pdf = Loader.loadPDF(new DocumentPdf().quotation(quote))) {
            var text = new PDFTextStripper().getText(pdf);
            assertTrue(pdf.getNumberOfPages() > 1);
            assertTrue(text.contains("QT-26-0001"));
            assertTrue(text.contains("Bill To:"));
            assertTrue(text.contains("QUOTED TOTAL"));
            assertTrue(text.contains("RM 77.96"));
            assertTrue(text.contains("Last term."));
            assertTrue(text.indexOf("THANK YOU FOR YOUR BUSINESS!") > text.indexOf("Last term."));
            assertFalse(text.contains("Provisional template"));
        }
    }

    @Test
    void invoiceAndReceiptUseTheirOwnLayouts() throws Exception {
        var invoice = new InvoiceView(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
                "INV-26-0001", FARE, ISSUED, snapshot());
        var receipt = new ReceiptView(UUID.randomUUID(), invoice.id(), invoice.bookingId(), "RCT-26-0001",
                FARE, "Transfer", ISSUED, "BANK-123", UUID.randomUUID(), ISSUED, "Private note");
        var renderer = new DocumentPdf();
        try (var pdf = Loader.loadPDF(renderer.invoice(invoice))) {
            var text = new PDFTextStripper().getText(pdf);
            assertTrue(text.contains("INVOICE"));
            assertTrue(text.contains("DETAILS"));
            assertTrue(text.contains("INV-26-0001"));
            assertTrue(text.contains("Actual toll"));
            assertTrue(text.contains("RM 77.96"));
            assertTrue(text.contains("THANK YOU FOR YOUR BUSINESS"));
        }
        try (var pdf = Loader.loadPDF(renderer.receipt(receipt, invoice, "Issuing Admin"))) {
            var text = new PDFTextStripper().getText(pdf);
            assertTrue(text.contains("OFFICIAL RECEIPT"));
            assertTrue(text.contains("RCT-26-0001"));
            assertTrue(text.contains("INV-26-0001"));
            assertTrue(text.contains("BANK-123"));
            assertTrue(text.contains("Issuing Admin"));
            assertFalse(text.contains("Private note"));
        }
    }

    private static com.fasterxml.jackson.databind.node.ObjectNode snapshot() {
        return new ObjectMapper().createObjectNode()
                .put("bookingReference", "BK-26-0001")
                .put("companyName", "Example Corporate")
                .put("companyRegistration", "XYZ123")
                .put("customer", "Example Customer")
                .put("pickup", "Kuala Lumpur International Airport Terminal 1")
                .put("dropoff", "Terminal Bersepadu Selatan")
                .put("serviceTime", "2026-12-12T15:00:00+08:00")
                .put("issuedBy", "Issuing Admin")
                .put("baseFare", new BigDecimal("75.00"))
                .put("tollFee", new BigDecimal("2.96"));
    }
}
