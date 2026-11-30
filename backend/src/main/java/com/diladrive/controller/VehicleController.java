package com.diladrive.controller;

import java.net.URI;
import java.util.UUID;
import com.diladrive.dto.VehicleInput;
import com.diladrive.dto.VehicleView;
import com.diladrive.dto.VehiclePage;
import com.diladrive.model.Vehicle.Status;
import com.diladrive.storage.PrivateImageResponse;
import com.diladrive.service.VehicleService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Max;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/vehicles")
class VehicleController {
    private final VehicleService vehicles;

    VehicleController(VehicleService vehicles) {
        this.vehicles = vehicles;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    ResponseEntity<VehicleView> create(@AuthenticationPrincipal UUID actor,
            @Valid @RequestPart("vehicle") VehicleInput.Create request, @RequestPart("roadtaxImage") MultipartFile roadtax) {
        VehicleView vehicle = vehicles.create(actor, request, roadtax);
        return ResponseEntity.created(URI.create("/api/vehicles/" + vehicle.id())).body(vehicle);
    }

    @GetMapping
    VehiclePage list(@AuthenticationPrincipal UUID actor, @RequestParam(required = false) String search,
            @RequestParam(required = false) UUID categoryId, @RequestParam(required = false) Status status,
            @RequestParam(required = false) Boolean roadtaxValid,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return vehicles.list(actor, search, categoryId, status, roadtaxValid, page, size);
    }

    @GetMapping("/{id}")
    VehicleView view(@AuthenticationPrincipal UUID actor, @PathVariable UUID id) {
        return vehicles.view(actor, id);
    }

    @PatchMapping(path = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    VehicleView update(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
                       @Valid @RequestBody VehicleInput.Update request) {
        return vehicles.update(actor, id, request, null);
    }

    @PatchMapping(path = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    VehicleView replaceRoadtax(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
            @Valid @RequestPart("vehicle") VehicleInput.Update request, @RequestPart("roadtaxImage") MultipartFile image) {
        return vehicles.update(actor, id, request, image);
    }

    @GetMapping("/{id}/documents/roadtax")
    ResponseEntity<byte[]> roadtax(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
                                  @RequestParam(defaultValue = "false") boolean download) {
        return PrivateImageResponse.build(vehicles.roadtax(actor, id), "roadtax", download);
    }
}
