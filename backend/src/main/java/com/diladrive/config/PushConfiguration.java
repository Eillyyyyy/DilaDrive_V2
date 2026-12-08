package com.diladrive.config;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;

import com.diladrive.service.FirebasePushGateway;
import com.diladrive.service.PushGateway;
import com.google.auth.oauth2.GoogleCredentials;
import com.google.auth.oauth2.ServiceAccountCredentials;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import com.google.firebase.messaging.FirebaseMessaging;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Chooses the push gateway at startup. Push stays off unless DILADRIVE_FCM_ENABLED=true and a readable
 * service account file for FIREBASE_PROJECT_ID is supplied. Any problem falls back to the disabled
 * gateway, so the API and the inbox keep working. Credential contents and paths are never logged.
 */
@Configuration(proxyBeanMethods = false)
class PushConfiguration {
    private static final Logger log = LoggerFactory.getLogger(PushConfiguration.class);
    private static final String APP_NAME = "diladrive-push";

    @Bean
    PushGateway pushGateway(@Value("${diladrive.push.enabled:false}") boolean enabled,
                            @Value("${diladrive.push.credentials-file:}") String credentialsFile,
                            @Value("${diladrive.push.project-id:}") String projectId) {
        if (!enabled) {
            log.info("Push delivery configured: no (DILADRIVE_FCM_ENABLED is not true)");
            return PushGateway.DISABLED;
        }
        if (credentialsFile.isBlank() || projectId.isBlank()) {
            log.warn("Push delivery configured: no (credentials file or FIREBASE_PROJECT_ID missing)");
            return PushGateway.DISABLED;
        }
        Path path = Path.of(credentialsFile.trim());
        if (!Files.isRegularFile(path) || !Files.isReadable(path)) {
            log.warn("Push delivery configured: no (the credentials file is not readable)");
            return PushGateway.DISABLED;
        }
        try (InputStream in = Files.newInputStream(path)) {
            GoogleCredentials credentials = GoogleCredentials.fromStream(in);
            if (!(credentials instanceof ServiceAccountCredentials account)) {
                log.warn("Push delivery configured: no (the credentials file is not a service account key)");
                return PushGateway.DISABLED;
            }
            if (account.getProjectId() != null && !account.getProjectId().equals(projectId.trim())) {
                log.warn("Push delivery configured: no (service account belongs to a different project)");
                return PushGateway.DISABLED;
            }
            FirebaseOptions options = FirebaseOptions.builder()
                    .setCredentials(credentials.createScoped("https://www.googleapis.com/auth/firebase.messaging"))
                    .setProjectId(projectId.trim())
                    .build();
            FirebaseApp app = FirebaseApp.getApps().stream()
                    .filter(existing -> existing.getName().equals(APP_NAME))
                    .findFirst()
                    .orElseGet(() -> FirebaseApp.initializeApp(options, APP_NAME));
            log.info("Push delivery configured: yes (project {})", projectId.trim());
            return new FirebasePushGateway(FirebaseMessaging.getInstance(app));
        } catch (IOException | RuntimeException failure) {
            log.warn("Push delivery configured: no (credentials could not be loaded: {})",
                    failure.getClass().getSimpleName());
            return PushGateway.DISABLED;
        }
    }
}
