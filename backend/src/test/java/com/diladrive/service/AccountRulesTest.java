package com.diladrive.service;

import com.diladrive.exception.AccountInputException;


import com.diladrive.dto.AccountInput.CustomerProfile;

import com.diladrive.model.Account.Role;
import com.diladrive.model.Customer.CustomerType;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import static org.junit.jupiter.api.Assertions.*;

class AccountRulesTest {
    @Test
    void enforcesRejectionReasons() {
        var rejected = com.diladrive.dto.AccountInput.Decision.REJECTED;
        var verified = com.diladrive.dto.AccountInput.Decision.VERIFIED;
        assertEquals("Missing IC", AccountRules.verificationReason(
                new com.diladrive.dto.AccountInput.Verification(rejected, " Missing IC ")));
        assertThrows(AccountInputException.class, () -> AccountRules.verificationReason(
                new com.diladrive.dto.AccountInput.Verification(rejected, " ")));
        assertNull(AccountRules.verificationReason(new com.diladrive.dto.AccountInput.Verification(verified, null)));
    }
    @Test
    void restrictsAdministrativeProfileUpdates() {
        var actor = java.util.UUID.randomUUID();
        var target = java.util.UUID.randomUUID();
        assertDoesNotThrow(() -> AccountRules.requireUpdate(Role.ADMIN, actor, Role.DRIVER, target));
        assertDoesNotThrow(() -> AccountRules.requireUpdate(Role.SUPER_ADMIN, actor, Role.ADMIN, target));
        assertThrows(AccessDeniedException.class, () -> AccountRules.requireUpdate(Role.ADMIN, actor, Role.ADMIN, target));
        assertThrows(AccessDeniedException.class, () -> AccountRules.requireUpdate(Role.SUPER_ADMIN, actor, Role.SUPER_ADMIN, target));
    }
    @Test
    void restrictsNonAdminViewToTheOwner() {
        var owner = java.util.UUID.randomUUID();
        var other = java.util.UUID.randomUUID();
        assertDoesNotThrow(() -> AccountRules.requireView(Role.DRIVER, owner, owner));
        assertDoesNotThrow(() -> AccountRules.requireView(Role.SUPER_ADMIN, owner, other));
        assertThrows(AccessDeniedException.class, () -> AccountRules.requireView(Role.CUSTOMER, owner, other));
    }
    @Test
    void delegatesAdminCreationOnlyToSuperAdmin() {
        assertDoesNotThrow(() -> AccountRules.requireStaffCreation(Role.SUPER_ADMIN, Role.ADMIN));
        assertDoesNotThrow(() -> AccountRules.requireStaffCreation(Role.ADMIN, Role.DRIVER));
        assertThrows(AccessDeniedException.class, () -> AccountRules.requireStaffCreation(Role.ADMIN, Role.ADMIN));
        assertThrows(AccessDeniedException.class, () -> AccountRules.requireStaffCreation(Role.CUSTOMER, Role.DRIVER));
    }

    @Test
    void requiresCorporateDetailsAndPrivateDocumentKeys() {
        assertDoesNotThrow(() -> AccountRules.validateCustomer(new CustomerProfile(CustomerType.CORPORATE, "School", null, "KL", "Contact")));
        assertThrows(AccountInputException.class, () -> AccountRules.validateCustomer(new CustomerProfile(CustomerType.CORPORATE, "School", null, " ", "Contact")));
        assertThrows(AccountInputException.class, () -> AccountRules.validateDriver(null));
        assertThrows(AccountInputException.class, () -> AccountRules.validatePassword("â‚¬".repeat(25)));
    }
}
