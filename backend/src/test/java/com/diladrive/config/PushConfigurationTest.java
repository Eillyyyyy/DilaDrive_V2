package com.diladrive.config;

import java.nio.file.Files;
import java.nio.file.Path;

import com.diladrive.service.PushGateway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.junit.jupiter.api.Assertions.*;

/** Startup fallbacks. Every unusable configuration must leave push disabled instead of failing startup. */
class PushConfigurationTest {
    private final PushConfiguration configuration = new PushConfiguration();

    @Test
    void staysDisabledUnlessExplicitlyEnabled() {
        assertSame(PushGateway.DISABLED, configuration.pushGateway(false, "C:/any.json", "diladrive-c2808"));
    }

    @Test
    void staysDisabledWithoutCredentialsOrProject(@TempDir Path dir) {
        assertSame(PushGateway.DISABLED, configuration.pushGateway(true, "", "diladrive-c2808"));
        assertSame(PushGateway.DISABLED, configuration.pushGateway(true, dir.resolve("key.json").toString(), ""));
        assertSame(PushGateway.DISABLED, configuration.pushGateway(true, dir.resolve("missing.json").toString(), "diladrive-c2808"));
    }

    @Test
    void staysDisabledForUnreadableOrNonServiceAccountFiles(@TempDir Path dir) throws Exception {
        Path garbage = Files.writeString(dir.resolve("garbage.json"), "not json");
        assertSame(PushGateway.DISABLED, configuration.pushGateway(true, garbage.toString(), "diladrive-c2808"));
        Path user = Files.writeString(dir.resolve("user.json"), """
                {"type":"authorized_user","client_id":"fixture","client_secret":"fixture","refresh_token":"fixture"}
                """);
        assertSame(PushGateway.DISABLED, configuration.pushGateway(true, user.toString(), "diladrive-c2808"));
    }
}
