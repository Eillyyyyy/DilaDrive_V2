package com.diladrive.service;

import java.util.Optional;
import java.util.UUID;

import com.diladrive.model.Account.Role;
import com.diladrive.model.Account.Status;
import com.diladrive.repository.AccountRepository;

import org.springframework.stereotype.Service;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ActiveAccountService {
    private final AccountRepository accounts;

    public ActiveAccountService(AccountRepository accounts) {
        this.accounts = accounts;
    }

    @Transactional(readOnly = true)
    public Optional<Role> findRole(UUID accountId) {
        return accounts.findRoleByIdAndStatus(accountId, Status.ACTIVE);
    }

    @Transactional(readOnly = true)
    public void requireAdmin(UUID accountId) {
        if (findRole(accountId).filter(role -> role == Role.ADMIN || role == Role.SUPER_ADMIN).isEmpty()) {
            throw new AccessDeniedException("Administrator access required");
        }
    }
}
