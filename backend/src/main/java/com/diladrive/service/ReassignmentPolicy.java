package com.diladrive.service;

import java.time.Duration;
import java.time.Instant;
import com.diladrive.exception.ServiceProblem;

import static com.diladrive.exception.ServiceProblem.Kind.CONFLICT;

final class ReassignmentPolicy {
    private static final Duration NORMAL_NOTICE = Duration.ofMinutes(120);

    private ReassignmentPolicy() {}

    static void validate(Instant now, Instant pickup, boolean emergency, String reason) {
        if (!now.isBefore(pickup)) {
            throw new ServiceProblem(CONFLICT, "Reassignment is closed at or after scheduled pickup");
        }
        if (Duration.between(now, pickup).compareTo(NORMAL_NOTICE) < 0 && !emergency) {
            throw new ServiceProblem(CONFLICT, "Emergency reassignment is required less than 120 minutes before pickup");
        }
        if (emergency && (reason == null || reason.isBlank())) {
            throw new ServiceProblem(CONFLICT, "An emergency reassignment requires a reason");
        }
    }
}
