package com.diladrive.controller;

import java.util.UUID;
import com.diladrive.dto.InvoiceView;
import com.diladrive.service.InvoiceService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/invoices")
class InvoiceController {
    private final InvoiceService invoices;

    InvoiceController(InvoiceService invoices) { this.invoices = invoices; }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    InvoiceView issue(@AuthenticationPrincipal UUID actor, @RequestParam UUID tripId) {
        return invoices.issue(actor, tripId);
    }
}
