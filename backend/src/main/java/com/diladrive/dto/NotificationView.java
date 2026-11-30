package com.diladrive.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record NotificationView(UUID id, String type, String title, String message, Instant createdAt,
                               boolean read, Instant readAt, String targetRoute) {
    public record Page(List<NotificationView> items, int page, int size, long total) {}
    public record UnreadCount(long unreadCount) {}
}
