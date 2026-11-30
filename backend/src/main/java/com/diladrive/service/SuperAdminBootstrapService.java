package com.diladrive.service;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

import com.diladrive.repository.SuperAdminBootstrapRepository;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SuperAdminBootstrapService {
    private final SuperAdminBootstrapRepository accounts;
    private final PasswordEncoder passwords;

    public SuperAdminBootstrapService(SuperAdminBootstrapRepository accounts, PasswordEncoder passwords) {
        this.accounts = accounts;
        this.passwords = passwords;
    }

    @Transactional
    public void initialize(String email, String password) {
        accounts.lockAccountWrites();
        if (accounts.activeSuperAdminExists()) {
            return;
        }

        String normalizedEmail = email == null ? "" : email.strip().toLowerCase(Locale.ROOT);
        if (!normalizedEmail.matches("[^\\s@]+@[^\\s@]+") || normalizedEmail.length() > 255) {
            throw new IllegalArgumentException("DILADRIVE_SUPER_ADMIN_EMAIL must be a valid email");
        }
        if (password == null || password.isBlank() || password.length() < 12 || password.indexOf(0) >= 0
                || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException(
                    "DILADRIVE_SUPER_ADMIN_PASSWORD must have at least 12 characters and at most 72 UTF-8 bytes");
        }
        if (!accounts.insertSuperAdmin(normalizedEmail, passwords.encode(password))) {
            throw new IllegalStateException("Super Admin bootstrap email is already in use");
        }
    }
}
