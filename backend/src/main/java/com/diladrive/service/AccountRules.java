package com.diladrive.service;

import com.diladrive.exception.AccountInputException;

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import com.diladrive.dto.AccountInput.CustomerProfile;
import com.diladrive.dto.AccountInput.DriverProfile;
import com.diladrive.dto.AccountInput.Verification;
import com.diladrive.dto.AccountInput.Decision;
import com.diladrive.model.Account.Role;
import com.diladrive.model.Customer.CustomerType;
import org.springframework.security.access.AccessDeniedException;

final class AccountRules {
    private AccountRules() {}

    static void requireStaffCreation(Role actor, Role target) {
        if ((actor == Role.ADMIN || actor == Role.SUPER_ADMIN) && target == Role.DRIVER
                || actor == Role.SUPER_ADMIN && target == Role.ADMIN) {
            return;
        }
        throw new AccessDeniedException("Account creation is not permitted");
    }

    static boolean isAdmin(Role role) {
        return role == Role.ADMIN || role == Role.SUPER_ADMIN;
    }

    static void requireView(Role role, UUID actor, UUID target) {
        if (!isAdmin(role) && !actor.equals(target)) {
            throw new AccessDeniedException("Account access is not permitted");
        }
    }

    static void requireUpdate(Role actor, UUID actorId, Role target, UUID targetId) {
        if (actorId.equals(targetId)
                || isAdmin(actor) && (target == Role.CUSTOMER || target == Role.DRIVER)
                || actor == Role.SUPER_ADMIN && target == Role.ADMIN) {
            return;
        }
        throw new AccessDeniedException("Account update is not permitted");
    }

    static void validateCustomer(CustomerProfile profile) {
        if (profile.type() == CustomerType.CORPORATE &&
                (optional(profile.companyName()) == null || optional(profile.companyAddress()) == null
                        || optional(profile.contactPerson()) == null)) {
            throw new AccountInputException("Corporate customers require company name, address and contact person");
        }
    }

    static void validateDriver(DriverProfile profile) {
        if (profile == null) {
            throw new AccountInputException("A driver profile is required");
        }
    }

    static void validatePassword(String password) {
        if (password.indexOf(0) >= 0 || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new AccountInputException("Password must fit within 72 UTF-8 bytes and contain no null characters");
        }
    }

    static String verificationReason(Verification request) {
        String reason = optional(request.reason());
        if (request.decision() == Decision.REJECTED && reason == null) {
            throw new AccountInputException("A rejection reason is required");
        }
        if (request.decision() == Decision.VERIFIED && reason != null) {
            throw new AccountInputException("A rejection reason applies only to rejected decisions");
        }
        return reason;
    }

    static String optional(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
