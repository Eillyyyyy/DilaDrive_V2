package com.diladrive.controller;

import java.time.LocalDate;
import java.util.UUID;
import com.diladrive.dto.BusinessDocumentView.*;
import com.diladrive.service.BusinessDocumentService;
import com.diladrive.storage.PrivatePdfResponse;
import jakarta.validation.constraints.*;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/business-documents")
class BusinessDocumentController {
    private final BusinessDocumentService documents;

    BusinessDocumentController(BusinessDocumentService documents) { this.documents = documents; }

    @GetMapping
    Page list(@AuthenticationPrincipal UUID actor, @RequestParam(required = false) Type type,
              @RequestParam(required = false) @Size(max = 120) String reference,
              @RequestParam(required = false) @Size(max = 120) String documentReference,
              @RequestParam(required = false) UUID bookingId,
              @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to,
              @RequestParam(defaultValue = "0") @Min(0) int page,
              @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return documents.list(actor, type, reference, documentReference, bookingId, from, to, page, size);
    }

    @GetMapping("/{type}/{id}")
    Detail detail(@AuthenticationPrincipal UUID actor, @PathVariable Type type, @PathVariable UUID id) {
        return documents.detail(actor, type, id);
    }

    @GetMapping("/{type}/{id}/pdf")
    ResponseEntity<byte[]> pdf(@AuthenticationPrincipal UUID actor, @PathVariable Type type, @PathVariable UUID id,
                              @RequestParam(defaultValue = "false") boolean download) {
        return PrivatePdfResponse.build(documents.pdf(actor, type, id), download);
    }
}
