package com.diladrive.dto;

import jakarta.validation.constraints.Size;

public record LogoutRequest(@Size(max = 4096) String deviceToken) {}
