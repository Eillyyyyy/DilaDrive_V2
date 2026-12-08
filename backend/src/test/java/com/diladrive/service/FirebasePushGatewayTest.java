package com.diladrive.service;

import java.util.Map;

import com.google.api.client.json.gson.GsonFactory;
import com.google.firebase.ErrorCode;
import com.google.firebase.messaging.MessagingErrorCode;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** Payload shape and FCM error mapping. Builds messages locally; nothing is sent. */
class FirebasePushGatewayTest {
    @Test
    @SuppressWarnings("unchecked")
    void buildsAMinimalAndroidMessageOnTheDiladriveChannel() throws Exception {
        var message = FirebasePushGateway.build("device-token", new PushGateway.Message(
                "11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222",
                "TRIP_ON_THE_WAY", "/trips/33333333-3333-3333-3333-333333333333",
                "Driver on the way", "Driver on the way for booking DD-0001"));
        var json = (Map<String, Object>) GsonFactory.getDefaultInstance()
                .createJsonParser(GsonFactory.getDefaultInstance().toString(message)).parse(Map.class);

        assertEquals("device-token", json.get("token"));
        var data = (Map<String, Object>) json.get("data");
        assertEquals(Map.of(
                "notificationId", "11111111-1111-1111-1111-111111111111",
                "accountId", "22222222-2222-2222-2222-222222222222",
                "type", "TRIP_ON_THE_WAY",
                "targetRoute", "/trips/33333333-3333-3333-3333-333333333333"), data);
        var notification = (Map<String, Object>) json.get("notification");
        assertEquals(Map.of("title", "Driver on the way", "body", "Driver on the way for booking DD-0001"), notification);
        var android = (Map<String, Object>) json.get("android");
        assertEquals("high", android.get("priority"));
        var androidNotification = (Map<String, Object>) android.get("notification");
        assertEquals(PushGateway.CHANNEL_ID, androidNotification.get("channel_id"));
        assertEquals("11111111-1111-1111-1111-111111111111", androidNotification.get("tag"));
    }

    @Test
    void ordinaryUpdatesUseNormalPriorityAndAnEmptyRouteWhenMissing() throws Exception {
        var message = FirebasePushGateway.build("t", new PushGateway.Message("n", "a", "ACCOUNT_VERIFICATION",
                null, "Account verification", "Your customer account was verified."));
        String json = GsonFactory.getDefaultInstance().toString(message);
        assertTrue(json.contains("\"priority\":\"normal\""), json);
        assertTrue(json.contains("\"targetRoute\":\"\""), json);
    }

    @Test
    void mapsFirebaseErrorsToSafeOutcomes() {
        assertEquals(PushGateway.Outcome.INVALID_TOKEN, FirebasePushGateway.classify(MessagingErrorCode.UNREGISTERED, ErrorCode.NOT_FOUND));
        assertEquals(PushGateway.Outcome.INVALID_TOKEN, FirebasePushGateway.classify(MessagingErrorCode.INVALID_ARGUMENT, ErrorCode.INVALID_ARGUMENT));
        assertEquals(PushGateway.Outcome.MISCONFIGURED, FirebasePushGateway.classify(MessagingErrorCode.SENDER_ID_MISMATCH, ErrorCode.PERMISSION_DENIED));
        assertEquals(PushGateway.Outcome.MISCONFIGURED, FirebasePushGateway.classify(null, ErrorCode.UNAUTHENTICATED));
        assertEquals(PushGateway.Outcome.MISCONFIGURED, FirebasePushGateway.classify(null, ErrorCode.PERMISSION_DENIED));
        assertEquals(PushGateway.Outcome.FAILED, FirebasePushGateway.classify(MessagingErrorCode.UNAVAILABLE, ErrorCode.UNAVAILABLE));
        assertEquals(PushGateway.Outcome.FAILED, FirebasePushGateway.classify(MessagingErrorCode.QUOTA_EXCEEDED, ErrorCode.RESOURCE_EXHAUSTED));
        assertEquals(PushGateway.Outcome.FAILED, FirebasePushGateway.classify(MessagingErrorCode.INTERNAL, ErrorCode.INTERNAL));
        assertEquals(PushGateway.Outcome.FAILED, FirebasePushGateway.classify(null, ErrorCode.UNAVAILABLE));
    }
}
