package com.diladrive.service;

import com.diladrive.repository.SuperAdminBootstrapRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class SuperAdminBootstrapServiceTest {
    private final SuperAdminBootstrapRepository accounts = mock(SuperAdminBootstrapRepository.class);
    private final PasswordEncoder passwords = mock(PasswordEncoder.class);
    private final SuperAdminBootstrapService bootstrap = new SuperAdminBootstrapService(accounts, passwords);
    private String password;

    @BeforeEach
    void generatePassword() {
        password = java.util.UUID.randomUUID().toString();
    }

    @Test
    void normalizesEmailAndSavesOnlyTheEncodedPasswordAfterLocking() {
        when(passwords.encode(password)).thenReturn("test-encoded-value");
        when(accounts.insertSuperAdmin("admin@example.test", "test-encoded-value")).thenReturn(true);

        bootstrap.initialize("  ADMIN@example.test ", password);

        var order = inOrder(accounts);
        order.verify(accounts).lockAccountWrites();
        order.verify(accounts).activeSuperAdminExists();
        order.verify(accounts).insertSuperAdmin("admin@example.test", "test-encoded-value");
    }

    @Test
    void restartNeedsNoCredentialsWhenAnActiveSuperAdminExists() {
        when(accounts.activeSuperAdminExists()).thenReturn(true);
        bootstrap.initialize(null, null);
        verifyNoInteractions(passwords);
        verify(accounts, never()).insertSuperAdmin(anyString(), anyString());
    }

    @Test
    void rejectsMissingCredentialsAndPasswordsThatExceedBcryptByteLimit() {
        assertThrows(IllegalArgumentException.class, () -> bootstrap.initialize(null, null));
        assertThrows(IllegalArgumentException.class, () -> bootstrap.initialize("admin@example.test", "€".repeat(25)));
        verifyNoInteractions(passwords);
    }

    @Test
    void accountCollisionFailsInitialization() {
        when(passwords.encode(password)).thenReturn("test-encoded-value");
        assertThrows(IllegalStateException.class, () -> bootstrap.initialize("admin@example.test", password));
        verify(accounts).insertSuperAdmin("admin@example.test", "test-encoded-value");
    }
}
