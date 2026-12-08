package com.diladrive.dto;

import com.diladrive.model.DeviceToken;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class DeviceTokenInput {
    private DeviceTokenInput() {
    }

    public record Register(@NotBlank @Size(max = 4096) String token,
                           @NotNull DeviceToken.Platform platform,
                           @Size(max = 4096) String previousToken) {
    }

    public record Revoke(@NotBlank @Size(max = 4096) String token) {
    }
}
