package com.diladrive.controller;

import java.util.UUID;
import com.diladrive.dto.DeviceTokenInput;
import com.diladrive.dto.NotificationView;
import com.diladrive.service.DeviceTokenService;
import com.diladrive.service.NotificationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/notifications")
class NotificationController {
    private final NotificationService notifications;
    private final DeviceTokenService devices;

    NotificationController(NotificationService notifications, DeviceTokenService devices) {
        this.notifications = notifications;
        this.devices = devices;
    }

    @GetMapping
    NotificationView.Page inbox(@AuthenticationPrincipal UUID actor,
                                @RequestParam(defaultValue = "0") @Min(0) int page,
                                @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return notifications.inbox(actor, page, size);
    }

    @GetMapping("/unread-count")
    NotificationView.UnreadCount unreadCount(@AuthenticationPrincipal UUID actor) {
        return notifications.unreadCount(actor);
    }

    @PutMapping("/device-token")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void registerDevice(@AuthenticationPrincipal UUID actor, @Valid @RequestBody DeviceTokenInput.Register input) {
        devices.register(actor, input);
    }

    @DeleteMapping("/device-token")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void unregisterDevice(@AuthenticationPrincipal UUID actor, @Valid @RequestBody DeviceTokenInput.Revoke input) {
        devices.unregister(actor, input);
    }

    @PutMapping("/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void markRead(@AuthenticationPrincipal UUID actor, @PathVariable UUID id) {
        notifications.markRead(actor, id);
    }
}
