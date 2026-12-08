package com.diladrive.service;

/**
 * Sends one push message to one device. Implementations never throw for delivery problems:
 * they report an {@link Outcome} so the caller can revoke dead tokens and keep going.
 */
public interface PushGateway {
    /** Android notification channel created by the Flutter app. */
    String CHANNEL_ID = "diladrive_updates";

    Outcome send(String deviceToken, Message message);

    enum Outcome {
        /** Accepted by FCM. Acceptance is not proof that the device displayed it. */
        SENT,
        /** The token is no longer valid and should be revoked. */
        INVALID_TOKEN,
        /** The server credentials or project are wrong. Nothing about the token is known. */
        MISCONFIGURED,
        /** A temporary or unknown failure. The inbox row still exists. */
        FAILED,
        /** Push delivery is turned off on this server. */
        DISABLED
    }

    /**
     * The minimal payload: the inbox title and message (event name and booking reference only),
     * plus identifiers the app needs to route a tap. No addresses, fares, phone numbers or names.
     */
    record Message(String notificationId, String accountId, String type, String targetRoute,
                   String title, String body) {
    }

    PushGateway DISABLED = (token, message) -> Outcome.DISABLED;
}
