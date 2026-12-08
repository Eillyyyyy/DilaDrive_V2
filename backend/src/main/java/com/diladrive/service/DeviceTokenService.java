package com.diladrive.service;

import java.util.UUID;

import com.diladrive.dto.DeviceTokenInput;
import com.diladrive.exception.ServiceProblem;
import com.diladrive.model.Account.Role;
import com.diladrive.model.DeviceToken.Platform;
import com.diladrive.repository.DeviceTokenRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Registration and ownership rules for push device tokens. The owner always comes from the JWT. */
@Service
public class DeviceTokenService {
    private final ActiveAccountService accounts;
    private final DeviceTokenRepository devices;

    public DeviceTokenService(ActiveAccountService accounts, DeviceTokenRepository devices) {
        this.accounts = accounts;
        this.devices = devices;
    }

    @Transactional
    public void register(UUID actor, DeviceTokenInput.Register input) {
        requireMobileAccount(actor);
        if (input.platform() != Platform.ANDROID) {
            throw new ServiceProblem(ServiceProblem.Kind.INVALID, "Only Android push registration is supported");
        }
        String token = input.token().trim();
        devices.register(actor, token, input.platform().name());
        String previous = input.previousToken() == null ? null : input.previousToken().trim();
        if (previous != null && !previous.isEmpty() && !previous.equals(token)) {
            devices.revokeOwned(actor, previous);
        }
    }

    @Transactional
    public void unregister(UUID actor, DeviceTokenInput.Revoke input) {
        requireMobileAccount(actor);
        // Same response whether or not a row matched, so token existence is not revealed.
        devices.revokeOwned(actor, input.token().trim());
    }

    private void requireMobileAccount(UUID actor) {
        Role role = accounts.findRole(actor).orElseThrow(() -> new AccessDeniedException("Active account required"));
        if (role != Role.CUSTOMER && role != Role.DRIVER) {
            throw new AccessDeniedException("Push registration is available to Customer and Driver accounts only");
        }
    }
}
