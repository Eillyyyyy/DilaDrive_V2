package com.diladrive.service;

import java.util.List;
import java.util.UUID;
import com.diladrive.model.Account;
import com.diladrive.repository.AccountRepository;
import com.diladrive.model.Booking;
import com.diladrive.model.Notification;
import com.diladrive.repository.NotificationRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

@Component
public class BookingNotifications {
    private final AccountRepository accounts;
    private final NotificationRepository notifications;
    private final ApplicationEventPublisher events;

    public BookingNotifications(AccountRepository accounts, NotificationRepository notifications,
                                ApplicationEventPublisher events) {
        this.accounts = accounts;
        this.notifications = notifications;
        this.events = events;
    }

    public void admins(Booking booking, String type, String title) {
        admins(booking, type, title, null);
    }

    public void admins(Booking booking, String type, String title, String documentReference) {
        accounts.findByRoleInAndStatus(List.of(Account.Role.ADMIN, Account.Role.SUPER_ADMIN), Account.Status.ACTIVE)
                .forEach(account -> send(account, booking, type, title, documentReference));
    }

    public void send(Account account, Booking booking, String type, String title) {
        send(account, booking, type, title, null);
    }

    public void send(Account account, Booking booking, String type, String title, String documentReference) {
        String subject = documentReference == null ? title : title + " (" + documentReference + ")";
        save(account, new Notification(account, type, title, subject + " for booking " + booking.getReference(),
                "/bookings/" + booking.getId()));
    }

    public void sendTrip(Account account, Booking booking, UUID trip, String type, String title) {
        save(account, new Notification(account, type, title, title + " for booking " + booking.getReference(),
                "/trips/" + trip));
    }

    private void save(Account account, Notification notification) {
        Notification saved = notifications.save(notification);
        // Push delivery listens for this after commit; a rollback discards both.
        events.publishEvent(NotificationCreated.of(saved, account.getId()));
    }
}
