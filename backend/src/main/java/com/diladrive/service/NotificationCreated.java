package com.diladrive.service;

import java.util.UUID;

import com.diladrive.model.Notification;

/** Published after an inbox row is saved. Delivered to push only after the transaction commits. */
public record NotificationCreated(UUID notificationId, UUID accountId, String type, String title,
                                  String body, String targetRoute) {
    public static NotificationCreated of(Notification saved, UUID accountId) {
        return new NotificationCreated(saved.getId(), accountId, saved.getType(), saved.getTitle(),
                saved.getDescription(), saved.getTargetRoute());
    }
}
