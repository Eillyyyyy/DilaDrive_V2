package com.diladrive.dto;

import java.util.UUID;
import com.diladrive.model.Account.Role;

public record TokenResponse(String accessToken, String tokenType, long expiresIn, UUID accountId, Role role) {}
