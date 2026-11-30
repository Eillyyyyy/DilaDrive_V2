package com.diladrive.controller;

import java.util.UUID;
import com.diladrive.dto.ReceiptInput;
import com.diladrive.dto.ReceiptView;
import com.diladrive.service.ReceiptService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/receipts")
class ReceiptController {
    private final ReceiptService receipts;

    ReceiptController(ReceiptService receipts) { this.receipts = receipts; }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    ReceiptView issue(@AuthenticationPrincipal UUID actor, @RequestParam UUID invoiceId,
                      @Valid @RequestBody ReceiptInput input) {
        return receipts.issue(actor, invoiceId, input);
    }
}
