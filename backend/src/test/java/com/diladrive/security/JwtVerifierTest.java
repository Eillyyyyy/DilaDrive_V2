package com.diladrive.security;

import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.UUID;

import io.jsonwebtoken.JwtBuilder;
import io.jsonwebtoken.Jwts;

import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.BadCredentialsException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class JwtVerifierTest {
    private final javax.crypto.SecretKey key = Jwts.SIG.HS256.key().build();
    private final JwtVerifier verifier = new JwtVerifier(Base64.getEncoder().encodeToString(key.getEncoded()),
            "test-issuer", "test-api");
    private final UUID account = UUID.randomUUID();

    @Test
    void acceptsSignedTokenWithRequiredClaims() {
        assertEquals(account, verifier.accountId(token().signWith(key).compact()));
    }

    @Test
    void rejectsWrongSignatureAndUnsecuredTokens() {
        assertInvalid(token().signWith(Jwts.SIG.HS256.key().build()).compact());
        assertInvalid(token().compact());
    }

    @Test
    void rejectsOtherAlgorithmsAndCompressedTokens() {
        assertInvalid(token().signWith(Jwts.SIG.HS384.key().build(), Jwts.SIG.HS384).compact());
        assertInvalid(token().compressWith(Jwts.ZIP.DEF).signWith(key).compact());
    }

    @Test
    void rejectsWrongIssuerOrAudience() {
        assertInvalid(token().issuer("different-issuer").signWith(key).compact());
        assertInvalid(token().audience().clear().add("another-api").and().signWith(key).compact());
    }

    @Test
    void rejectsExpiredAndMissingExpirationAndInvalidSubject() {
        assertInvalid(token().expiration(Date.from(Instant.now().minusSeconds(60))).signWith(key).compact());
        assertInvalid(token().expiration(null).signWith(key).compact());
        assertInvalid(token().subject("1-1-1-1-1").signWith(key).compact());
    }

    @Test
    void rejectsBlankMalformedAndShortKeys() {
        assertThrows(IllegalArgumentException.class, () -> new JwtVerifier("", "issuer", "audience"));
        assertThrows(IllegalArgumentException.class, () -> new JwtVerifier("!", "issuer", "audience"));
        assertThrows(IllegalArgumentException.class,
                () -> new JwtVerifier(Base64.getEncoder().encodeToString(new byte[31]), "issuer", "audience"));
    }

    private JwtBuilder token() {
        return Jwts.builder().issuer("test-issuer").audience().add("test-api").and().subject(account.toString())
                .expiration(Date.from(Instant.now().plusSeconds(300)));
    }

    private void assertInvalid(String token) {
        assertThrows(BadCredentialsException.class, () -> verifier.accountId(token));
    }
}
