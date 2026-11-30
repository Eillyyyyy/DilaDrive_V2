package com.diladrive.storage;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

import com.diladrive.dto.InvoiceView;
import com.diladrive.dto.QuotationView;
import com.diladrive.dto.ReceiptView;
import com.fasterxml.jackson.databind.JsonNode;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.springframework.stereotype.Component;

@Component
public class DocumentPdf {
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm z")
            .withZone(ZoneId.of("Asia/Kuala_Lumpur"));
    private static final int LINE_LENGTH = 82;

    public byte[] quotation(QuotationView quote) {
        var rows = common(quote.snapshot(), quote.number(), quote.issuedAt());
        add(rows, "Revision", Integer.toString(quote.revision()));
        add(rows, "Valid until", DATE.format(quote.validUntil()));
        add(rows, "Terms", quote.terms());
        add(rows, "Total", money(quote.amount()));
        add(rows, "Issued by", text(quote.snapshot(), "issuedBy"));
        return render("Quotation", rows);
    }

    public byte[] invoice(InvoiceView invoice) {
        var snapshot = invoice.snapshot();
        var rows = common(snapshot, invoice.number(), invoice.issuedAt());
        add(rows, "Base fare", money(snapshot, "baseFare"));
        add(rows, "Actual toll", money(snapshot, "tollFee"));
        add(rows, "Actual parking", money(snapshot, "parkingFee"));
        add(rows, "Additional service minutes", text(snapshot, "extraMinutes"));
        add(rows, "Extra charge", money(snapshot, "extraCharge"));
        add(rows, "Total", money(invoice.amount()));
        add(rows, "Issued by", text(snapshot, "issuedBy"));
        return render("Invoice", rows);
    }

    public byte[] receipt(ReceiptView receipt, InvoiceView invoice) {
        var rows = common(invoice.snapshot(), receipt.number(), receipt.issuedAt());
        add(rows, "Invoice", invoice.number());
        add(rows, "Payment date", DATE.format(receipt.paymentDate()));
        add(rows, "Payment method", receipt.paymentMethod());
        add(rows, "Payment reference", receipt.paymentReference());
        add(rows, "Total received", money(receipt.amountReceived()));
        add(rows, "Issued by (account ID)", receipt.issuedBy().toString());
        return render("Receipt", rows);
    }

    private static List<String> common(JsonNode snapshot, String number, Instant issuedAt) {
        var rows = new ArrayList<String>();
        add(rows, "Company details", text(snapshot, "companyDetails"));
        add(rows, "Document reference", number);
        add(rows, "Issued", DATE.format(issuedAt));
        add(rows, "Customer", text(snapshot, "customer"));
        add(rows, "Email", text(snapshot, "customerEmail"));
        add(rows, "Corporate customer", text(snapshot, "companyName"));
        add(rows, "Corporate registration", text(snapshot, "companyRegistration"));
        add(rows, "Corporate address", text(snapshot, "companyAddress"));
        add(rows, "Booking reference", text(snapshot, "bookingReference"));
        add(rows, "Pickup", text(snapshot, "pickup"));
        add(rows, "Drop-off", text(snapshot, "dropoff"));
        add(rows, "Scheduled service (Malaysia)", text(snapshot, "serviceTime"));
        add(rows, "Vehicle category", text(snapshot, "vehicleCategory"));
        return rows;
    }

    private static byte[] render(String type, List<String> rows) {
        try (var document = new PDDocument(); var output = new ByteArrayOutputStream()) {
            var heading = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
            var body = new PDType1Font(Standard14Fonts.FontName.COURIER);
            var lines = rows.stream().flatMap(row -> wrapped(row, body).stream()).toList();
            for (int offset = 0; offset < lines.size(); offset += 45) {
                var page = new PDPage(PDRectangle.A4);
                document.addPage(page);
                try (var content = new PDPageContentStream(document, page)) {
                    content.beginText();
                    content.setFont(heading, 18);
                    content.newLineAtOffset(50, 788);
                    content.showText("Fadilah Transportation");
                    content.newLineAtOffset(0, -24);
                    content.setFont(heading, 12);
                    content.showText(type + " | Provisional template");
                    content.newLineAtOffset(0, -26);
                    content.setFont(body, 10);
                    for (var line : lines.subList(offset, Math.min(offset + 45, lines.size()))) {
                        content.showText(line);
                        content.newLineAtOffset(0, -14);
                    }
                    content.endText();
                }
            }
            document.save(output);
            return output.toByteArray();
        } catch (IOException exception) {
            throw new IllegalStateException("Document PDF could not be rendered", exception);
        }
    }

    private static List<String> wrapped(String row, PDType1Font font) {
        var safe = new StringBuilder();
        row.codePoints().forEach(value -> {
            if (Character.isWhitespace(value) || Character.isISOControl(value)) {
                safe.append(' ');
                return;
            }
            var character = Character.toString(value);
            try {
                font.encode(character);
                safe.append(character);
            } catch (IllegalArgumentException exception) {
                safe.append('?');
            } catch (IOException exception) {
                throw new IllegalStateException("Document font encoding failed", exception);
            }
        });
        var result = new ArrayList<String>();
        String remaining = safe.toString();
        while (remaining.length() > LINE_LENGTH) {
            int space = remaining.lastIndexOf(' ', LINE_LENGTH);
            int end = space > 0 ? space : LINE_LENGTH;
            result.add(remaining.substring(0, end));
            remaining = remaining.substring(end).stripLeading();
        }
        result.add(remaining);
        return result;
    }

    private static void add(List<String> rows, String label, String value) {
        if (value != null && !value.isBlank()) rows.add(label + ": " + value);
    }

    private static String text(JsonNode data, String key) { return data.path(key).asText(null); }

    private static String money(JsonNode data, String key) {
        var amount = data.path(key);
        return amount.isNumber() ? money(amount.decimalValue()) : null;
    }

    private static String money(BigDecimal amount) {
        return "MYR " + amount.setScale(2, RoundingMode.UNNECESSARY).toPlainString();
    }
}
