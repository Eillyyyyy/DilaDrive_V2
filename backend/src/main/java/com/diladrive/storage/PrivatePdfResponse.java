package com.diladrive.storage;

import com.diladrive.dto.BusinessDocumentView.Pdf;
import org.springframework.http.*;

public final class PrivatePdfResponse {
    private PrivatePdfResponse() {}

    public static ResponseEntity<byte[]> build(Pdf pdf, boolean download) {
        String name = pdf.reference().replaceAll("[^a-zA-Z0-9_-]", "_");
        var disposition = (download ? ContentDisposition.attachment() : ContentDisposition.inline())
                .filename(name + ".pdf").build();
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "sandbox").body(pdf.bytes());
    }
}
