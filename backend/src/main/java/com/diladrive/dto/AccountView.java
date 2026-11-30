package com.diladrive.dto;

import java.time.Instant;
import java.util.UUID;
import com.diladrive.model.Account.Role;
import com.diladrive.model.Account.Status;

public record AccountView(UUID id, String email, String fullName, String phone, Role role, Status status,
                          Instant createdAt) {}
