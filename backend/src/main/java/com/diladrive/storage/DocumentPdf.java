package com.diladrive.storage;

import java.io.IOException;

import com.diladrive.dto.InvoiceView;
import com.diladrive.dto.QuotationView;
import com.diladrive.dto.ReceiptView;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.springframework.stereotype.Component;

@Component
public class DocumentPdf {
    public byte[] quotation(QuotationView quote) {
        return BusinessPaperPdf.render(paper -> paper.quotation(quote));
    }

    public byte[] invoice(InvoiceView invoice) {
        return BusinessPaperPdf.render(paper -> paper.invoice(invoice));
    }

    public byte[] receipt(ReceiptView receipt, InvoiceView invoice, String issuedBy) {
        return BusinessPaperPdf.render(paper -> paper.receipt(receipt, invoice, issuedBy));
    }

    static String encodable(String row, PDType1Font font) {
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
        return safe.toString();
    }
}
