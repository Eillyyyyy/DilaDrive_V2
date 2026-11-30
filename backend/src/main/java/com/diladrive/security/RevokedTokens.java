package com.diladrive.security;

import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

@Component
public class RevokedTokens {
    private final ConcurrentHashMap<String, Instant> tokens = new ConcurrentHashMap<>();

    public void revoke(JwtVerifier.Session session) {
        Instant now = Instant.now();
        tokens.entrySet().removeIf(entry -> !entry.getValue().isAfter(now));
        if (session.expiresAt().isAfter(now)) {
            tokens.put(session.tokenId(), session.expiresAt());
        }
    }

    boolean contains(String tokenId) {
        return tokenId != null && tokens.containsKey(tokenId);
    }
}
