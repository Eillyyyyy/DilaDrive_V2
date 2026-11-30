package com.diladrive.exception;

public class ServiceProblem extends RuntimeException {
    private final Kind kind;

    public ServiceProblem(Kind kind, String message) {
        super(message);
        this.kind = kind;
    }

    public Kind kind() { return kind; }

    public enum Kind { INVALID, MISSING, CONFLICT, UNAVAILABLE }
}
