package com.diladrive.storage;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import com.diladrive.dto.QuotationView;
import com.diladrive.dto.InvoiceView;
import com.diladrive.dto.ReceiptView;
import com.fasterxml.jackson.databind.JsonNode;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;

final class BusinessPaperPdf implements AutoCloseable {
    private static final ZoneId MALAYSIA = ZoneId.of("Asia/Kuala_Lumpur");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d/M/uuuu").withZone(MALAYSIA);
    private static final DateTimeFormatter SERVICE_DATE = DateTimeFormatter.ofPattern("EEE, d MMM uuuu", Locale.ENGLISH)
            .withZone(MALAYSIA);
    private static final DateTimeFormatter SERVICE_TIME = DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH)
            .withZone(MALAYSIA);
    private static final float LEFT = 34;
    private static final float RIGHT = PDRectangle.A4.getWidth() - LEFT;
    private static final float BOTTOM = 36;
    private static final float BODY = 10;
    private static final float LEADING = 15;

    private final PDDocument document;
    private final PDType1Font regular = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
    private final PDType1Font bold = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
    private final PDType1Font boldItalic = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD_OBLIQUE);
    private PDPageContentStream content;
    private float y;

    private BusinessPaperPdf(PDDocument document) throws IOException {
        this.document = document;
        newPage();
    }

    @FunctionalInterface
    interface Paper {
        void write(BusinessPaperPdf layout) throws IOException;
    }

    static byte[] render(Paper paper) {
        try (var document = new PDDocument(); var output = new ByteArrayOutputStream()) {
            try (var layout = new BusinessPaperPdf(document)) {
                paper.write(layout);
            }
            document.save(output);
            return output.toByteArray();
        } catch (IOException exception) {
            throw new IllegalStateException("Business document PDF could not be rendered", exception);
        }
    }

    void quotation(QuotationView quote) throws IOException {
        var snapshot = quote.snapshot();
        letterhead();
        content.setNonStrokingColor(new Color(124, 124, 124));
        right("Quotation", regular, 25, RIGHT, y - 11);
        content.setNonStrokingColor(Color.BLACK);
        y -= 64;
        text("122, Lorong Balai Raya, Batu 4", regular, BODY, LEFT, y);
        text("Jalan Gombak, 53000 Kuala Lumpur, Wilayah Persekutuan", regular, BODY, LEFT, y - LEADING);
        text("Phone: 0196668073", regular, BODY, LEFT, y - 2 * LEADING);
        var metadata = wrapped("Quotation  " + quote.number(), bold, BODY, 180);
        right("DATE  " + DATE.format(quote.issuedAt()), regular, BODY, RIGHT, y);
        float metadataY = y - LEADING;
        for (var line : metadata) {
            right(line, bold, BODY, RIGHT, metadataY);
            metadataY -= LEADING;
        }
        y = Math.min(y - 2 * LEADING, metadataY) - LEADING;
        paragraph(label("Prepared by", value(snapshot, "issuedBy")), regular);
        paragraph(value(snapshot, "companyDetails"), regular);

        billTo(snapshot, "Bill To:");

        y -= 12;
        var pickup = value(snapshot, "pickup");
        var dropoff = value(snapshot, "dropoff");
        paragraph("Comments or special instructions:", bold);
        paragraph("1. " + pickup, regular);
        paragraph("2. " + dropoff, regular);

        y -= 8;
        table("Description", "Amount", tripLines(snapshot, quote.amount()), 65, true);
        quotationTotal(quote.amount());
        paragraph("Valid until " + DATE.format(quote.validUntil()) + ".", regular);
        paragraph("Terms and conditions", bold);
        paragraph(quote.terms(), regular);

        ensure(64);
        y -= 18;
        paragraph("For questions about this quotation, contact Fadilah at 0196668073 or dila3602@gmail.com.", regular);
        y -= 13;
        center("THANK YOU FOR YOUR BUSINESS!", bold, 12, LEFT, RIGHT, y);
    }

    void invoice(InvoiceView invoice) throws IOException {
        var snapshot = invoice.snapshot();
        var supplier = "FADILAH TRANSPORTION";
        text(supplier, bold, 18, LEFT, y);
        text("TR0242559-U", regular, 9, LEFT + width(supplier, bold, 18) + 15, y);
        y -= 16;
        paragraph("122, Lorong Balai Raya, Batu 4 Jalan Gombak, Kampung Sungai Merali, 53000 Kuala Lumpur, Wilayah Persekutuan",
                regular, 260);
        paragraph("Contact: 0196668073", regular);
        paragraph("Email: dila3602@gmail.com", regular);
        paragraph(value(snapshot, "companyDetails"), regular);
        y -= 28;
        text("INVOICE", bold, 26, (LEFT + RIGHT - width("INVOICE", bold, 26)) / 2, y);
        y -= 14;
        float end = y - 12;
        for (var line : wrapped(label("Invoice. No", invoice.number()), regular, BODY, 180)) {
            right(line, regular, BODY, RIGHT, end);
            end -= LEADING;
        }
        right("Date: " + DATE.format(invoice.issuedAt()), regular, BODY, RIGHT, end);
        billTo(snapshot, "To:", RIGHT - LEFT - 195);
        y = Math.min(y, end - LEADING);
        var rows = tripLines(snapshot, snapshot.path("baseFare").isNumber()
                ? snapshot.path("baseFare").decimalValue() : invoice.amount());
        addCharge(rows, snapshot, "Actual toll", "tollFee");
        addCharge(rows, snapshot, "Actual parking", "parkingFee");
        addCharge(rows, snapshot, "Extra charge", "extraCharge");
        y -= 26;
        float divider = table("DETAILS", "AMOUNT", rows, 145, false);
        ensure(46);
        content.setNonStrokingColor(new Color(233, 236, 238));
        content.addRect(divider, y - 24, RIGHT - divider, 24);
        content.fill();
        content.addRect(divider, y - 24, RIGHT - divider, 24);
        content.stroke();
        content.setNonStrokingColor(Color.BLACK);
        right("TOTAL", bold, 14, divider - 12, y - 17);
        content.setNonStrokingColor(new Color(58, 76, 99));
        text("RM", bold, 14, divider + 9, y - 17);
        right(currency(invoice.amount()), bold, 14, RIGHT - 9, y - 17);
        content.setNonStrokingColor(Color.BLACK);
        y -= 63;
        ensure(63);
        paragraph("Payment transfer to MAYBANK 164221509046 (FADILAH TRANSPORTION)", regular);
        paragraph("For any inquiries, contact 0196668073 (Fadilah) or email at dila3602@gmail.com", regular);
        y -= 22;
        center("THANK YOU FOR YOUR BUSINESS", boldItalic, 10, LEFT, RIGHT, y);
    }

    void receipt(ReceiptView receipt, InvoiceView invoice, String issuedBy) throws IOException {
        var snapshot = invoice.snapshot();
        letterhead();
        float numberY = y;
        content.setNonStrokingColor(new Color(179, 38, 30));
        for (var number : wrapped("No. " + receipt.number(), bold, 13, 185)) {
            right(number, bold, 13, RIGHT, numberY);
            numberY -= LEADING;
        }
        content.setNonStrokingColor(Color.BLACK);
        y = Math.min(y - 61, numberY);
        paragraph("122, Lorong Balai Raya, Batu 4, Jalan Gombak, 53000 Kuala Lumpur, Wilayah Persekutuan", regular);
        y -= 12;
        content.setNonStrokingColor(new Color(107, 91, 111));
        content.addRect(LEFT, y - 25, RIGHT - LEFT, 25);
        content.fill();
        content.setNonStrokingColor(Color.WHITE);
        text("LIMO & TAXI SERVICE OFFICIAL RECEIPT", bold, BODY, LEFT + 10, y - 16);
        right("DATE: " + DATE.format(receipt.issuedAt()), bold, BODY, RIGHT - 10, y - 16);
        content.setNonStrokingColor(Color.BLACK);
        y -= 50;
        paragraph(label("From", value(snapshot, "pickup")), regular);
        paragraph(label("To", value(snapshot, "dropoff")), regular);
        paragraph("Being payment of: Transport service, invoice " + invoice.number(), regular);
        var service = serviceDate(value(snapshot, "serviceTime"));
        if (service != null) paragraph(SERVICE_DATE.format(service) + "   " + SERVICE_TIME.format(service), regular);
        paragraph(label("Customer", value(snapshot, "customer")), regular);
        paragraph(label("Vehicle category", value(snapshot, "vehicleCategory")), regular);
        paragraph(label("Payment method", receipt.paymentMethod()), regular);
        paragraph("Payment date: " + DATE.format(receipt.paymentDate()), regular);
        paragraph(label("Payment reference", receipt.paymentReference()), regular);
        ensure(80);
        y -= 10;
        var category = value(snapshot, "vehicleCategory").toLowerCase(Locale.ROOT);
        checkbox(LEFT, "1 WAY", true);
        checkbox(LEFT + 75, "2 WAY", false);
        checkbox(LEFT + 150, "VAN", category.contains("van"));
        y -= 21;
        var method = receipt.paymentMethod().strip().toUpperCase(Locale.ROOT);
        checkbox(LEFT, "CASH", method.equals("CASH"));
        checkbox(LEFT + 75, "ONLINE", List.of("ONLINE", "TRANSFER", "BANK TRANSFER").contains(method));
        checkbox(LEFT + 150, "CREDIT CARD", List.of("CREDIT_CARD", "CREDIT CARD").contains(method));
        y -= 15;
        total("TOTAL RECEIVED", receipt.amountReceived());
        paragraph("For future bookings, please call at least two hours before the booking.", regular);
        paragraph(label("Driver", value(snapshot, "driverName")), regular);
        paragraph(label("Issued by", issuedBy), regular);
    }

    private void letterhead() throws IOException {
        text("FADILAH", bold, 21, LEFT, y);
        text("TRANSPORTATION", bold, 21, LEFT, y - 22);
        text("(TR0242559-U)", regular, 9, LEFT, y - 40);
    }

    private void billTo(JsonNode snapshot, String heading) throws IOException {
        billTo(snapshot, heading, RIGHT - LEFT);
    }

    private void billTo(JsonNode snapshot, String heading, float maxWidth) throws IOException {
        y -= 12;
        paragraph(heading, bold);
        var customer = value(snapshot, "customer");
        var company = value(snapshot, "companyName");
        paragraph(company.isBlank() ? customer : company, regular, maxWidth);
        if (!company.isBlank()) {
            paragraph(value(snapshot, "companyAddress"), regular, maxWidth);
            paragraph(label("Supplier no", value(snapshot, "companyRegistration")), regular, maxWidth);
            paragraph(label("Attention", customer), regular, maxWidth);
        }
    }

    private ArrayList<TableLine> tripLines(JsonNode snapshot, BigDecimal amount) {
        var rows = new ArrayList<TableLine>();
        var service = serviceDate(value(snapshot, "serviceTime"));
        if (service != null) rows.add(new TableLine(SERVICE_DATE.format(service), ""));
        var customer = value(snapshot, "customer");
        if (!customer.isBlank()) rows.add(new TableLine(customer, ""));
        rows.add(new TableLine((service == null ? "" : SERVICE_TIME.format(service) + ": ")
                + "From " + value(snapshot, "pickup") + " to " + value(snapshot, "dropoff"), currency(amount)));
        var booking = label("Booking reference", value(snapshot, "bookingReference"));
        if (!booking.isBlank()) rows.add(new TableLine(booking, ""));
        return rows;
    }

    private static void addCharge(List<TableLine> rows, JsonNode snapshot, String label, String key) {
        var amount = snapshot.path(key);
        if (amount.isNumber() && amount.decimalValue().signum() != 0) {
            rows.add(new TableLine(label, currency(amount.decimalValue())));
        }
    }

    private void total(String label, BigDecimal amount) throws IOException {
        ensure(55);
        y -= 26;
        var total = "RM " + currency(amount);
        right(total, bold, 20, RIGHT, y);
        right(label, bold, BODY, RIGHT - width(total, bold, 20) - 16, y);
        y -= 22;
        line(LEFT, y, RIGHT, y);
        y -= 20;
    }

    private record TableLine(String description, String amount) {}

    private void quotationTotal(BigDecimal amount) throws IOException {
        ensure(57);
        var total = "RM " + currency(amount);
        float cellWidth = Math.max(65, width(total, bold, BODY) + 22);
        content.setNonStrokingColor(new Color(235, 235, 235));
        content.addRect(RIGHT - cellWidth, y - 24, cellWidth, 24);
        content.fill();
        content.setNonStrokingColor(Color.BLACK);
        content.addRect(RIGHT - cellWidth, y - 24, cellWidth, 24);
        content.stroke();
        right("QUOTED TOTAL", bold, BODY, RIGHT - cellWidth - 11, y - 16);
        center(total, bold, BODY, RIGHT - cellWidth, RIGHT, y - 16);
        y -= 43;
    }

    private float table(String heading, String amountHeading, List<TableLine> description,
                        float amountWidth, boolean quotation) throws IOException {
        for (var row : description) {
            if (row.amount().isEmpty()) continue;
            var value = quotation ? "RM " + row.amount() : row.amount();
            amountWidth = Math.max(amountWidth, width(value, quotation ? bold : regular, BODY) + 22);
        }
        float divider = RIGHT - amountWidth;
        var lines = new ArrayList<TableLine>();
        for (var row : description) {
            var wrapped = wrapped(row.description(), regular, BODY, divider - LEFT - 22);
            for (int i = 0; i < wrapped.size(); i++) {
                lines.add(new TableLine(wrapped.get(i), i == 0 ? row.amount() : ""));
            }
        }
        int offset = 0;
        do {
            ensure(54);
            int count = Math.min(lines.size() - offset, (int) ((y - BOTTOM - 39) / LEADING));
            float top = y;
            float header = top - 23;
            float bottom = header - 16 - count * LEADING;
            content.setNonStrokingColor(new Color(235, 235, 235));
            content.addRect(LEFT, header, RIGHT - LEFT, top - header);
            content.fill();
            content.setNonStrokingColor(Color.BLACK);
            content.addRect(LEFT, bottom, RIGHT - LEFT, top - bottom);
            content.stroke();
            line(divider, top, divider, bottom);
            line(LEFT, header, RIGHT, header);
            if (quotation) {
                center(heading, bold, BODY, LEFT, divider, top - 15);
            } else {
                text(heading, bold, BODY, LEFT + 11, top - 15);
            }
            center(amountHeading, bold, BODY, divider, RIGHT, top - 15);
            for (int i = 0; i < count; i++) {
                var row = lines.get(offset + i);
                float baseline = header - 17 - i * LEADING;
                text(row.description(), regular, BODY, LEFT + 11, baseline);
                if (!row.amount().isEmpty()) right(row.amount(), regular, BODY, RIGHT - 11, baseline);
            }
            offset += count;
            y = bottom;
            if (offset < lines.size()) newPage();
        } while (offset < lines.size());
        return divider;
    }

    private void paragraph(String value, PDType1Font font) throws IOException {
        paragraph(value, font, RIGHT - LEFT);
    }

    private void paragraph(String value, PDType1Font font, float maxWidth) throws IOException {
        if (value == null || value.isBlank()) return;
        for (var line : wrapped(value, font, BODY, maxWidth)) {
            ensure(LEADING);
            text(line, font, BODY, LEFT, y);
            y -= LEADING;
        }
    }

    private List<String> wrapped(String value, PDType1Font font, float size, float maxWidth) throws IOException {
        var lines = new ArrayList<String>();
        var text = DocumentPdf.encodable(value, font).strip();
        int start = 0;
        while (start < text.length()) {
            int end = start;
            int space = -1;
            float used = 0;
            while (end < text.length()) {
                char character = text.charAt(end);
                float next = width(String.valueOf(character), font, size);
                if (used + next > maxWidth && end > start) break;
                if (character == ' ') space = end;
                used += next;
                end++;
            }
            if (end < text.length() && space > start) end = space;
            lines.add(text.substring(start, end).stripTrailing());
            start = end;
            while (start < text.length() && text.charAt(start) == ' ') start++;
        }
        return lines;
    }

    private void ensure(float height) throws IOException {
        if (y - height < BOTTOM) newPage();
    }

    private void newPage() throws IOException {
        if (content != null) content.close();
        var page = new PDPage(PDRectangle.A4);
        document.addPage(page);
        content = new PDPageContentStream(document, page);
        content.setLineWidth(.6f);
        y = PDRectangle.A4.getHeight() - 52;
    }

    private void right(String value, PDType1Font font, float size, float edge, float baseline) throws IOException {
        text(value, font, size, edge - width(value, font, size), baseline);
    }

    private void center(String value, PDType1Font font, float size, float left, float right, float baseline)
            throws IOException {
        text(value, font, size, (left + right - width(value, font, size)) / 2, baseline);
    }

    private static float width(String value, PDType1Font font, float size) throws IOException {
        return font.getStringWidth(DocumentPdf.encodable(value, font)) / 1000 * size;
    }

    private void text(String value, PDType1Font font, float size, float x, float baseline) throws IOException {
        content.beginText();
        content.setFont(font, size);
        content.newLineAtOffset(x, baseline);
        content.showText(DocumentPdf.encodable(value, font));
        content.endText();
    }

    private void line(float x1, float y1, float x2, float y2) throws IOException {
        content.moveTo(x1, y1);
        content.lineTo(x2, y2);
        content.stroke();
    }

    private void checkbox(float x, String label, boolean checked) throws IOException {
        content.addRect(x, y - 3, 11, 11);
        content.stroke();
        if (checked) {
            line(x + 2, y + 2, x + 5, y - 1);
            line(x + 5, y - 1, x + 9, y + 6);
        }
        text(label, bold, BODY, x + 16, y);
    }

    private static String value(JsonNode snapshot, String key) { return snapshot.path(key).asText(""); }

    private static String currency(BigDecimal amount) { return amount.setScale(2).toPlainString(); }

    private static String label(String name, String value) {
        return value == null || value.isBlank() ? "" : name + ": " + value;
    }

    private static OffsetDateTime serviceDate(String value) {
        try {
            return OffsetDateTime.parse(value);
        } catch (DateTimeParseException exception) {
            return null;
        }
    }

    @Override
    public void close() throws IOException { content.close(); }
}
