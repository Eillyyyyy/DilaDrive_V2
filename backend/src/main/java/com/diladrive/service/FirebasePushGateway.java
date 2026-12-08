package com.diladrive.service;

import java.time.Duration;

import com.google.firebase.ErrorCode;
import com.google.firebase.messaging.AndroidConfig;
import com.google.firebase.messaging.AndroidNotification;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingException;
import com.google.firebase.messaging.MessagingErrorCode;
import com.google.firebase.messaging.Notification;

/** FCM HTTP v1 delivery through the Firebase Admin SDK. */
public class FirebasePushGateway implements PushGateway {
    private static final long TIME_TO_LIVE = Duration.ofHours(24).toMillis();

    private final FirebaseMessaging messaging;

    public FirebasePushGateway(FirebaseMessaging messaging) {
        this.messaging = messaging;
    }

    @Override
    public Outcome send(String deviceToken, PushGateway.Message message) {
        try {
            messaging.send(build(deviceToken, message));
            return Outcome.SENT;
        } catch (FirebaseMessagingException failure) {
            return classify(failure.getMessagingErrorCode(), failure.getErrorCode());
        } catch (RuntimeException failure) {
            return Outcome.FAILED;
        }
    }

    static com.google.firebase.messaging.Message build(String deviceToken, PushGateway.Message message) {
        boolean urgent = message.type().startsWith("TRIP_") || message.type().equals("DRIVER_ASSIGNED");
        return com.google.firebase.messaging.Message.builder()
                .setToken(deviceToken)
                .setNotification(Notification.builder().setTitle(message.title()).setBody(message.body()).build())
                .putData("notificationId", message.notificationId())
                .putData("accountId", message.accountId())
                .putData("type", message.type())
                .putData("targetRoute", message.targetRoute() == null ? "" : message.targetRoute())
                .setAndroidConfig(AndroidConfig.builder()
                        .setPriority(urgent ? AndroidConfig.Priority.HIGH : AndroidConfig.Priority.NORMAL)
                        .setTtl(TIME_TO_LIVE)
                        .setNotification(AndroidNotification.builder()
                                .setChannelId(CHANNEL_ID)
                                // A repeated message for the same inbox row replaces the earlier one.
                                .setTag(message.notificationId())
                                .setIcon("ic_stat_notification")
                                .build())
                        .build())
                .build();
    }

    static Outcome classify(MessagingErrorCode messagingCode, ErrorCode errorCode) {
        if (messagingCode != null) {
            return switch (messagingCode) {
                case UNREGISTERED, INVALID_ARGUMENT -> Outcome.INVALID_TOKEN;
                case SENDER_ID_MISMATCH -> Outcome.MISCONFIGURED;
                default -> Outcome.FAILED;
            };
        }
        if (errorCode == ErrorCode.UNAUTHENTICATED || errorCode == ErrorCode.PERMISSION_DENIED) {
            return Outcome.MISCONFIGURED;
        }
        return Outcome.FAILED;
    }
}
