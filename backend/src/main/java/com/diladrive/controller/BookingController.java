package com.diladrive.controller;

import java.net.URI;
import java.util.UUID;
import java.time.LocalDate;
import com.diladrive.dto.BookingInput;
import com.diladrive.dto.BookingView;
import com.diladrive.dto.BookingPage;
import com.diladrive.model.Booking.Status;
import com.diladrive.service.BookingService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Max;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/bookings")
class BookingController {
    private final BookingService bookings;

    BookingController(BookingService bookings) {
        this.bookings = bookings;
    }

    @PostMapping("/estimate")
    BookingView.Estimate estimate(@AuthenticationPrincipal UUID actor, @Valid @RequestBody BookingInput input) {
        return bookings.estimate(actor, input);
    }

    @PostMapping("/{id}/estimate")
    BookingView.Estimate estimateUpdate(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
                                        @Valid @RequestBody BookingInput input) {
        return bookings.estimate(actor, id, input);
    }

    @PostMapping
    ResponseEntity<BookingView> create(@AuthenticationPrincipal UUID actor, @Valid @RequestBody BookingInput input) {
        var booking = bookings.create(actor, input);
        return ResponseEntity.created(URI.create("/api/bookings/" + booking.id())).body(booking);
    }

    @GetMapping("/{id}")
    BookingView view(@AuthenticationPrincipal UUID actor, @PathVariable UUID id) {
        return bookings.view(actor, id);
    }

    @PutMapping("/{id}")
    BookingView update(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
                       @Valid @RequestBody BookingInput.Update request) {
        return bookings.update(actor, id, request);
    }

    @PostMapping("/{id}/cancel")
    BookingView cancel(@AuthenticationPrincipal UUID actor, @PathVariable UUID id) {
        return bookings.cancel(actor, id);
    }

    @GetMapping
    BookingPage list(@AuthenticationPrincipal UUID actor, @RequestParam(required=false) String reference,
                     @RequestParam(required=false) Status status, @RequestParam(required=false) LocalDate from,
                     @RequestParam(required=false) LocalDate to, @RequestParam(defaultValue="0") @Min(0) int page,
                     @RequestParam(defaultValue="20") @Min(1) @Max(100) int size) {
        return bookings.list(actor, reference, status, from, to, page, size);
    }
}
