package com.diladrive.service;

import com.diladrive.repository.DeviceLogoutRepository;
import com.diladrive.dto.LoginRequest;
import com.diladrive.dto.TokenResponse;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

import com.diladrive.model.Account.Status;
import com.diladrive.util.AccountEmail;
import com.diladrive.repository.AccountRepository;
import com.diladrive.security.JwtVerifier;
import com.diladrive.security.RevokedTokens;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
public class AuthService {
    private final AccountRepository accounts;
    private final PasswordEncoder passwords;
    private final JwtVerifier jwt;
    private final RevokedTokens revoked;
    private final DeviceLogoutRepository devices;
    private final Duration lifetime;
    private final String dummyHash;

    public AuthService(AccountRepository accounts, PasswordEncoder passwords, JwtVerifier jwt,
                       RevokedTokens revoked, DeviceLogoutRepository devices,
                       @Value("${diladrive.security.jwt.lifetime}") Duration lifetime) {
        if (lifetime.toSeconds() < 1) {
            throw new IllegalArgumentException("JWT lifetime must be at least one second");
        }
        this.accounts = accounts;
        this.passwords = passwords;
        this.jwt = jwt;
        this.revoked = revoked;
        this.devices = devices;
        this.lifetime = lifetime;
        dummyHash = passwords.encode(UUID.randomUUID().toString());
    }

    @Transactional(readOnly = true)
    public TokenResponse login(LoginRequest request) {
        if (request.password().getBytes(StandardCharsets.UTF_8).length > 72 || request.password().indexOf(0) >= 0) {
            throw new BadCredentialsException("Invalid credentials");
        }
        var account = accounts.findByEmail(AccountEmail.normalize(request.email())).orElse(null);
        boolean matches = passwords.matches(request.password(), account == null ? dummyHash : account.getPasswordHash());
        if (!matches || account == null || account.getStatus() != Status.ACTIVE) {
            throw new BadCredentialsException("Invalid credentials");
        }
        return new TokenResponse(jwt.issue(account.getId(), Instant.now().plus(lifetime)),
                "Bearer", lifetime.toSeconds(), account.getId(), account.getRole());
    }

    @Transactional
    public void logout(JwtVerifier.Session session, String deviceToken) {
        if (session.tokenId() == null || session.tokenId().isBlank()) {
            throw new BadCredentialsException("Invalid session token");
        }
        if (deviceToken != null) {
            devices.revoke(session.accountId(), deviceToken);
        }
        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        revoked.revoke(session);
                    }
                });
    }
}
