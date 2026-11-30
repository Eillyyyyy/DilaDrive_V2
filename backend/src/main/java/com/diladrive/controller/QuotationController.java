package com.diladrive.controller;

import java.util.List;
import java.util.UUID;
import com.diladrive.dto.QuotationInput;
import com.diladrive.dto.QuotationView;
import com.diladrive.service.QuotationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/quotations")
class QuotationController {
    private final QuotationService quotations;

    QuotationController(QuotationService quotations) { this.quotations = quotations; }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    QuotationView draft(@AuthenticationPrincipal UUID actor, @RequestParam UUID bookingId,
                        @Valid @RequestBody QuotationInput input) {
        return quotations.draft(actor, bookingId, input);
    }

    @PutMapping("/{id}")
    QuotationView update(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
                         @Valid @RequestBody QuotationInput input) {
        return quotations.update(actor, id, input);
    }

    @PostMapping("/{id}/issue")
    QuotationView issue(@AuthenticationPrincipal UUID actor, @PathVariable UUID id) {
        return quotations.issue(actor, id);
    }

    @GetMapping("/{id}")
    QuotationView view(@AuthenticationPrincipal UUID actor, @PathVariable UUID id) {
        return quotations.view(actor, id);
    }

    @PostMapping("/{id}/response")
    QuotationView respond(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
                          @Valid @RequestBody QuotationInput.Response input) {
        return quotations.respond(actor, id, input);
    }

    @GetMapping
    List<QuotationView> list(@AuthenticationPrincipal UUID actor, @RequestParam UUID bookingId) {
        return quotations.list(actor, bookingId);
    }
}
