package com.diladrive.controller;

import java.util.List;
import java.util.UUID;
import com.diladrive.dto.CategoryPrice;
import com.diladrive.dto.PricingInput;
import com.diladrive.service.PricingService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/vehicle-categories")
class PricingController {
    private final PricingService pricing;

    PricingController(PricingService pricing) {
        this.pricing = pricing;
    }

    @GetMapping
    List<CategoryPrice> categories(@AuthenticationPrincipal UUID actor) {
        return pricing.list(actor);
    }

    @PutMapping("/{id}/pricing")
    CategoryPrice configure(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
                            @Valid @RequestBody PricingInput input) {
        return pricing.configure(actor, id, input.ratePerKm());
    }
}
