package com.diladrive.controller;

import java.util.UUID;

import com.diladrive.dto.AssignmentInput.Review;
import com.diladrive.dto.AssignmentInput.Reassign;
import com.diladrive.dto.AssignmentView;
import com.diladrive.service.AssignmentService;
import com.diladrive.dto.BookingView;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/bookings")
class AssignmentController {
    private final AssignmentService assignments;

    AssignmentController(AssignmentService assignments) {
        this.assignments = assignments;
    }

    @PostMapping("/{id}/decision")
    BookingView decide(@AuthenticationPrincipal UUID actor, @PathVariable UUID id, @Valid @RequestBody Review review) {
        return assignments.decide(actor, id, review);
    }

    @GetMapping("/{id}/replacement-resources")
    AssignmentView.ReplacementOptions replacements(@AuthenticationPrincipal UUID actor, @PathVariable UUID id) {
        return assignments.replacements(actor, id);
    }

    @PostMapping("/{id}/reassign")
    AssignmentView.Reassigned reassign(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
                                     @Valid @RequestBody Reassign request) {
        return assignments.reassign(actor, id, request);
    }
}
