package com.diladrive.dto;

import java.util.UUID;
import jakarta.validation.constraints.NotNull;

public final class AssignmentInput {
    private AssignmentInput() {}

    public record Review(@NotNull Decision decision, String reason, UUID replacementVehicleId) {}
    public record Reassign(@NotNull UUID expectedAssignmentId, @NotNull UUID replacementVehicleId,
                           boolean emergency, String reason) {}
    public enum Decision { APPROVE, REJECT }
}
