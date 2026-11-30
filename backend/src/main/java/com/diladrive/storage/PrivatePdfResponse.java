package com.diladrive.storage;

import org.springframework.http.*;

public final class PrivatePdfResponse {
    private PrivatePdfResponse() {}

    public static ResponseEntity<byte[]> build(byte[] bytes, String name, boolean download) {
        var disposition = (download ? ContentDisposition.attachment() : ContentDisposition.inline())
                .filename(name + ".pdf").build();
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Security-Policy", "sandbox").body(bytes);
    }
}
