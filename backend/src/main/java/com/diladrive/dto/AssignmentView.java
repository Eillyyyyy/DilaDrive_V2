package com.diladrive.dto;

import java.util.List;
import java.util.UUID;

public final class AssignmentView {
    private AssignmentView() {}

    public record ReplacementOptions(UUID currentAssignmentId, List<BookingView.Resource> resources) {}
    public record Reassigned(UUID previousAssignmentId, UUID assignmentId, UUID tripId, BookingView booking) {}
}
