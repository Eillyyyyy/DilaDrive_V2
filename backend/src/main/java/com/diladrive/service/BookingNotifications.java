package com.diladrive.service;

import java.util.List;
import java.util.UUID;
import com.diladrive.model.Account;
import com.diladrive.repository.AccountRepository;
import com.diladrive.model.Booking;
import com.diladrive.model.Notification;
import com.diladrive.repository.NotificationRepository;
import org.springframework.stereotype.Component;

@Component
public class BookingNotifications {
    private final AccountRepository accounts;
    private final NotificationRepository notifications;

    public BookingNotifications(AccountRepository accounts, NotificationRepository notifications) {
        this.accounts = accounts;
        this.notifications = notifications;
    }

    public void admins(Booking booking, String type, String title) {
        accounts.findByRoleInAndStatus(List.of(Account.Role.ADMIN, Account.Role.SUPER_ADMIN), Account.Status.ACTIVE)
                .forEach(account -> send(account, booking, type, title));
    }

    public void send(Account account, Booking booking, String type, String title) {
        notifications.save(new Notification(account, type, title, title + " for booking " + booking.getReference(),
                "/bookings/" + booking.getId()));
    }

    public void sendTrip(Account account, Booking booking, UUID trip, String type, String title) {
        notifications.save(new Notification(account, type, title, title + " for booking " + booking.getReference(),
                "/trips/" + trip));
    }
}
