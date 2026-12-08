package com.diladrive.service;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import com.diladrive.repository.DeviceTokenRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Mocked delivery logic. No Firebase or network is involved. */
class PushNotificationServiceTest {
    private final DeviceTokenRepository devices = mock(DeviceTokenRepository.class);
    private final UUID account = UUID.randomUUID();
    private final NotificationCreated event = new NotificationCreated(UUID.randomUUID(), account,
            "BOOKING_APPROVED", "Booking approved", "Booking approved for booking DD-0001", "/bookings/abc");

    @BeforeEach
    void allowCurrentRegistrations() {
        when(devices.isDeliverable(eq(account), anyString())).thenReturn(true);
    }

    @Test
    void rechecksEachCandidateAfterEarlierSendBeforeSendingIt() {
        when(devices.deliverable(account)).thenReturn(List.of("first", "switched", "signed-out", "last"));
        var gateway = new RecordingGateway(PushGateway.Outcome.SENT) {
            @Override public Outcome send(String token, Message message) {
                if (token.equals("first")) {
                    when(devices.isDeliverable(account, "switched")).thenReturn(false);
                    when(devices.isDeliverable(account, "signed-out")).thenReturn(false);
                }
                return super.send(token, message);
            }
        };
        service(gateway).onCreated(event);

        assertEquals(List.of("first", "last"), gateway.tokens);
        verify(devices, never()).revokeOwned(any(), any());
    }

    @Test
    void recheckFailureSkipsOnlyTheUnverifiedCandidate() {
        when(devices.deliverable(account)).thenReturn(List.of("unverified", "current"));
        when(devices.isDeliverable(account, "unverified")).thenThrow(new IllegalStateException("database failure"));
        var gateway = new RecordingGateway(PushGateway.Outcome.SENT);
        service(gateway).onCreated(event);

        assertEquals(List.of("current"), gateway.tokens);
    }

    @Test
    void sendsTheMinimalPayloadToEveryActiveTokenOfTheRecipient() {
        when(devices.deliverable(account)).thenReturn(List.of("token-a", "token-b"));
        var gateway = new RecordingGateway(PushGateway.Outcome.SENT);
        service(gateway).onCreated(event);

        assertEquals(List.of("token-a", "token-b"), gateway.tokens);
        var message = gateway.messages.get(0);
        assertEquals(event.notificationId().toString(), message.notificationId());
        assertEquals(account.toString(), message.accountId());
        assertEquals("BOOKING_APPROVED", message.type());
        assertEquals("/bookings/abc", message.targetRoute());
        assertEquals("Booking approved", message.title());
        assertEquals("Booking approved for booking DD-0001", message.body());
        verify(devices, never()).revokeOwned(any(), any());
    }

    @Test
    void revokesOnlyInvalidTokensAndOnlyForTheRecipient() {
        when(devices.deliverable(account)).thenReturn(List.of("dead", "alive"));
        var gateway = new RecordingGateway(null) {
            @Override public Outcome send(String token, Message message) {
                super.send(token, message);
                return token.equals("dead") ? Outcome.INVALID_TOKEN : Outcome.SENT;
            }
        };
        service(gateway).onCreated(event);

        verify(devices).revokeOwned(account, "dead");
        verify(devices, never()).revokeOwned(account, "alive");
        assertEquals(2, gateway.tokens.size());
    }

    @Test
    void oneFailingDeviceDoesNotStopTheOthers() {
        when(devices.deliverable(account)).thenReturn(List.of("throws", "fails", "ok"));
        var gateway = new RecordingGateway(null) {
            @Override public Outcome send(String token, Message message) {
                super.send(token, message);
                if (token.equals("throws")) throw new IllegalStateException("simulated outage");
                return token.equals("fails") ? Outcome.FAILED : Outcome.SENT;
            }
        };
        assertDoesNotThrow(() -> service(gateway).onCreated(event));
        assertEquals(List.of("throws", "fails", "ok"), gateway.tokens);
        verify(devices, never()).revokeOwned(any(), any());
    }

    @Test
    void misconfiguredCredentialsNeverRevokeTokens() {
        when(devices.deliverable(account)).thenReturn(List.of("a", "b"));
        service(new RecordingGateway(PushGateway.Outcome.MISCONFIGURED)).onCreated(event);
        verify(devices, never()).revokeOwned(any(), any());
    }

    @Test
    void disabledPushStopsAfterTheFirstAttempt() {
        when(devices.deliverable(account)).thenReturn(List.of("a", "b"));
        var gateway = new RecordingGateway(PushGateway.Outcome.DISABLED);
        service(gateway).onCreated(event);
        assertEquals(1, gateway.tokens.size());
    }

    @Test
    void noTokensOrLookupFailureSendsNothing() {
        var gateway = new RecordingGateway(PushGateway.Outcome.SENT);
        when(devices.deliverable(account)).thenReturn(List.of());
        service(gateway).onCreated(event);
        when(devices.deliverable(account)).thenThrow(new IllegalStateException("database down"));
        assertDoesNotThrow(() -> service(gateway).onCreated(event));
        assertTrue(gateway.tokens.isEmpty());
    }

    @Test
    void aFullQueueIsDroppedWithoutFailingTheCaller() {
        var service = new PushNotificationService(devices, new RecordingGateway(PushGateway.Outcome.SENT),
                task -> { throw new java.util.concurrent.RejectedExecutionException("full"); });
        assertDoesNotThrow(() -> service.onCreated(event));
        verifyNoInteractions(devices);
    }

    private PushNotificationService service(PushGateway gateway) {
        return new PushNotificationService(devices, gateway, Runnable::run);
    }

    static class RecordingGateway implements PushGateway {
        final List<String> tokens = new ArrayList<>();
        final List<Message> messages = new ArrayList<>();
        private final Outcome outcome;

        RecordingGateway(Outcome outcome) { this.outcome = outcome; }

        @Override public Outcome send(String token, Message message) {
            tokens.add(token);
            messages.add(message);
            return outcome;
        }
    }
}
