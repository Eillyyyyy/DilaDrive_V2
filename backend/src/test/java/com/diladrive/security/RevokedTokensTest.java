package com.diladrive.security;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class RevokedTokensTest {
    @Test
    void tracksOnlyRevokedUnexpiredSessions() {
        var registry = new RevokedTokens();
        var owner = UUID.randomUUID();
        registry.revoke(new JwtVerifier.Session(owner, "current", Instant.now().plusSeconds(60)));
        registry.revoke(new JwtVerifier.Session(owner, "expired", Instant.now().minusSeconds(60)));
        assertTrue(registry.contains("current"));
        assertFalse(registry.contains("expired"));
        assertFalse(registry.contains("other"));
    }
}
