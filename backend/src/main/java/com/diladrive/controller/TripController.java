package com.diladrive.controller;

import java.time.LocalDate;
import java.util.UUID;
import com.diladrive.dto.TripView;
import com.diladrive.model.Trip;
import com.diladrive.service.TripService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.Valid;
import com.diladrive.dto.TripInput;
import com.diladrive.storage.PrivateImageResponse;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/trips")
class TripController {
    private final TripService trips;

    TripController(TripService trips) { this.trips = trips; }

    @GetMapping
    TripView.Page list(@AuthenticationPrincipal UUID actor, @RequestParam(required=false) Trip.Status status,
                       @RequestParam(required=false) TripView.Scope scope, @RequestParam(required=false) LocalDate from,
                       @RequestParam(required=false) LocalDate to, @RequestParam(required=false) String reference,
                       @RequestParam(required=false) UUID bookingId,
                       @RequestParam(defaultValue="0") @Min(0) int page,
                       @RequestParam(defaultValue="20") @Min(1) @Max(100) int size) {
        return trips.list(actor,status,scope,from,to,reference,bookingId,page,size);
    }

    @GetMapping("/{id}")
    TripView detail(@AuthenticationPrincipal UUID actor, @PathVariable UUID id) { return trips.view(actor,id); }

    @PatchMapping("/{id}/status")
    TripView advance(@AuthenticationPrincipal UUID actor, @PathVariable UUID id, @Valid @RequestBody TripInput.Milestone input) {
        return trips.advance(actor,id,input.status());
    }

    @PutMapping(path="/{id}/proof", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    TripView uploadProof(@AuthenticationPrincipal UUID actor, @PathVariable UUID id, @RequestPart("image") MultipartFile image) {
        return trips.uploadProof(actor,id,image);
    }

    @GetMapping("/{id}/proof")
    ResponseEntity<byte[]> proof(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
                                 @RequestParam(defaultValue="false") boolean download) {
        return PrivateImageResponse.build(trips.proof(actor,id),"proof-of-service",download);
    }

    @PostMapping("/{id}/charges/preview")
    TripView.Charges preview(@AuthenticationPrincipal UUID actor, @PathVariable UUID id, @Valid @RequestBody TripInput.Charges input) {
        return trips.previewCharges(actor,id,input);
    }

    @PostMapping("/{id}/charges/confirm")
    TripView.Charges confirm(@AuthenticationPrincipal UUID actor, @PathVariable UUID id, @Valid @RequestBody TripInput.Charges input) {
        return trips.confirmCharges(actor,id,input);
    }
}
