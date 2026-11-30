package com.diladrive.security;

import java.util.Base64;
import java.util.Date;
import java.time.Instant;
import java.util.UUID;

import javax.crypto.spec.SecretKeySpec;

import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.UnsupportedJwtException;

import org.springframework.security.authentication.BadCredentialsException;

public final class JwtVerifier {
    private final JwtParser parser;
    private final SecretKeySpec key;
    private final String issuer;
    private final String audience;

    public JwtVerifier(String encodedSecret, String issuer, String audience) {
        byte[] secret;
        try {
            secret = Base64.getDecoder().decode(encodedSecret);
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("DILADRIVE_JWT_SECRET_BASE64 must contain a Base64 encoded key");
        }
        if (secret.length < 32) {
            throw new IllegalArgumentException("DILADRIVE_JWT_SECRET_BASE64 must decode to at least 32 bytes");
        }
        if (issuer.isBlank() || audience.isBlank()) {
            throw new IllegalArgumentException("JWT issuer and audience must be nonblank");
        }

        key = new SecretKeySpec(secret, "HmacSHA256");
        this.issuer = issuer;
        this.audience = audience;
        parser = Jwts.parser()
                .keyLocator(header -> {
                    if (!Jwts.SIG.HS256.getId().equals(header.getAlgorithm())
                            || header.getCompressionAlgorithm() != null) {
                        throw new UnsupportedJwtException("Unsupported bearer token");
                    }
                    return key;
                })
                .requireIssuer(issuer)
                .requireAudience(audience)
                .build();
    }

    UUID accountId(String token) {
        return verify(token).accountId();
    }

    public String issue(UUID accountId, Instant expiresAt) {
        return Jwts.builder().issuer(issuer).audience().add(audience).and()
                .subject(accountId.toString()).id(UUID.randomUUID().toString())
                .issuedAt(Date.from(Instant.now())).expiration(Date.from(expiresAt))
                .signWith(key, Jwts.SIG.HS256).compact();
    }

    Session verify(String token) {
        try {
            var claims = parser.parseSignedClaims(token).getPayload();
            String subject = claims.getSubject();
            if (claims.getExpiration() == null || subject == null) {
                throw new BadCredentialsException("Invalid bearer token");
            }
            UUID id = UUID.fromString(subject);
            if (!id.toString().equals(subject)) {
                throw new BadCredentialsException("Invalid bearer token");
            }
            return new Session(id, claims.getId(), claims.getExpiration().toInstant());
        } catch (JwtException | IllegalArgumentException exception) {
            throw new BadCredentialsException("Invalid bearer token");
        }
    }

    public record Session(UUID accountId, String tokenId, Instant expiresAt) {}
}
