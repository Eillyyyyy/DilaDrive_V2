package com.diladrive.service;

import java.time.Clock;
import java.util.UUID;
import com.diladrive.dto.NotificationView;
import com.diladrive.exception.ServiceProblem;
import com.diladrive.mapper.NotificationMapper;
import com.diladrive.repository.NotificationRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class NotificationService {
    private final ActiveAccountService accounts;
    private final NotificationRepository notifications;
    private final NotificationMapper mapper;
    private final Clock clock;

    public NotificationService(ActiveAccountService accounts, NotificationRepository notifications,
                               NotificationMapper mapper, Clock clock) {
        this.accounts = accounts;
        this.notifications = notifications;
        this.mapper = mapper;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public NotificationView.Page inbox(UUID actor, int page, int size) {
        requireActive(actor);
        var results = notifications.findByAccountIdOrderByCreatedAtDescIdDesc(actor, PageRequest.of(page, size));
        return new NotificationView.Page(results.stream().map(mapper::view).toList(),
                page, size, results.getTotalElements());
    }

    @Transactional(readOnly = true)
    public NotificationView.UnreadCount unreadCount(UUID actor) {
        requireActive(actor);
        return new NotificationView.UnreadCount(notifications.countByAccountIdAndReadAtIsNull(actor));
    }

    @Transactional
    public void markRead(UUID actor, UUID id) {
        requireActive(actor);
        if (notifications.markUnreadAsRead(actor, id, clock.instant()) == 0
                && !notifications.existsByAccountIdAndId(actor, id)) {
            throw new ServiceProblem(ServiceProblem.Kind.MISSING, "Notification not found");
        }
    }

    private void requireActive(UUID actor) {
        accounts.findRole(actor).orElseThrow(() -> new AccessDeniedException("Active account required"));
    }
}
