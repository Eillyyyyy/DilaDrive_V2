package com.diladrive.controller;

import java.util.UUID;
import com.diladrive.dto.PurchaseOrderInput;
import com.diladrive.dto.PurchaseOrderView;
import com.diladrive.service.PurchaseOrderService;
import com.diladrive.storage.PrivatePdfResponse;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/purchase-orders")
class PurchaseOrderController {
    private final PurchaseOrderService orders;

    PurchaseOrderController(PurchaseOrderService orders) { this.orders = orders; }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    PurchaseOrderView record(@AuthenticationPrincipal UUID actor, @RequestParam UUID bookingId,
                             @Valid @RequestPart("metadata") PurchaseOrderInput input,
                             @RequestPart("document") MultipartFile document) {
        return orders.record(actor, bookingId, input, document);
    }

    @GetMapping("/{id}")
    PurchaseOrderView view(@AuthenticationPrincipal UUID actor, @PathVariable UUID id) {
        return orders.view(actor, id);
    }

    @GetMapping("/{id}/pdf")
    ResponseEntity<byte[]> pdf(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
                              @RequestParam(defaultValue = "false") boolean download) {
        return PrivatePdfResponse.build(orders.download(actor, id), "purchase-order-" + id, download);
    }
}
