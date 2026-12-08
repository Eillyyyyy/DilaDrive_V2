package com.diladrive.service;

import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

import com.diladrive.repository.DeviceTokenRepository;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Mirrors each committed inbox row to the recipient's Android devices.
 *
 * <p>Runs only after the business transaction commits, on a small background pool, so a rolled-back
 * change sends nothing and a Firebase outage can neither fail nor slow a request. Delivery is best
 * effort: FCM acceptance is not proof of display, and a message is never retried here. The inbox row
 * remains the record of the event.
 */
@Service
public class PushNotificationService {
    private static final Logger log = LoggerFactory.getLogger(PushNotificationService.class);

    private final DeviceTokenRepository devices;
    private final PushGateway gateway;
    private final Executor executor;
    private final ExecutorService ownedExecutor;
    private final AtomicBoolean misconfigurationReported = new AtomicBoolean();

    @Autowired
    public PushNotificationService(DeviceTokenRepository devices, PushGateway gateway) {
        this(devices, gateway, newPool());
    }

    PushNotificationService(DeviceTokenRepository devices, PushGateway gateway, Executor executor) {
        this.devices = devices;
        this.gateway = gateway;
        this.executor = executor;
        this.ownedExecutor = executor instanceof ExecutorService service ? service : null;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onCreated(NotificationCreated event) {
        try {
            executor.execute(() -> deliver(event));
        } catch (RejectedExecutionException full) {
            log.warn("Push queue full; {} kept in the inbox only", event.type());
        }
    }

    void deliver(NotificationCreated event) {
        List<String> tokens;
        try {
            tokens = devices.deliverable(event.accountId());
        } catch (RuntimeException failure) {
            log.warn("Push skipped for {}: device lookup failed ({})", event.type(), failure.getClass().getSimpleName());
            return;
        }
        if (tokens.isEmpty()) {
            return;
        }
        var message = new PushGateway.Message(event.notificationId().toString(), event.accountId().toString(),
                event.type(), event.targetRoute(), event.title(), event.body());
        int sent = 0;
        int revoked = 0;
        int failed = 0;
        for (String token : tokens) {
            try {
                if (!devices.isDeliverable(event.accountId(), token)) {
                    continue;
                }
            } catch (RuntimeException failure) {
                failed++;
                log.warn("Push skipped for {}: device recheck failed ({})", event.type(),
                        failure.getClass().getSimpleName());
                continue;
            }
            PushGateway.Outcome outcome;
            try {
                outcome = gateway.send(token, message);
            } catch (RuntimeException failure) {
                outcome = PushGateway.Outcome.FAILED;
            }
            switch (outcome) {
                case SENT -> sent++;
                case INVALID_TOKEN -> {
                    revoked += revokeQuietly(event, token);
                }
                case MISCONFIGURED -> {
                    failed++;
                    if (misconfigurationReported.compareAndSet(false, true)) {
                        log.error("Firebase rejected push credentials or project. Check the service account and FIREBASE_PROJECT_ID.");
                    }
                }
                case DISABLED -> {
                    return;
                }
                case FAILED -> failed++;
            }
        }
        log.info("Push {}: {} sent, {} token(s) revoked, {} failed", event.type(), sent, revoked, failed);
    }

    private int revokeQuietly(NotificationCreated event, String token) {
        try {
            // Scoped to the recipient, so a token that has since moved to another account is untouched.
            return devices.revokeOwned(event.accountId(), token);
        } catch (RuntimeException failure) {
            log.warn("Could not revoke an invalid device token ({})", failure.getClass().getSimpleName());
            return 0;
        }
    }

    @PreDestroy
    void shutdown() throws InterruptedException {
        if (ownedExecutor != null) {
            ownedExecutor.shutdown();
            ownedExecutor.awaitTermination(10, TimeUnit.SECONDS);
        }
    }

    private static ExecutorService newPool() {
        AtomicInteger counter = new AtomicInteger();
        return new ThreadPoolExecutor(1, 2, 60, TimeUnit.SECONDS, new ArrayBlockingQueue<>(500), runnable -> {
            Thread thread = new Thread(runnable, "push-" + counter.incrementAndGet());
            thread.setDaemon(true);
            return thread;
        }, new ThreadPoolExecutor.AbortPolicy());
    }
}
