package com.diladrive.exception;

public class FileProblem extends RuntimeException {
    private final Kind kind;

    public FileProblem(String message, Kind kind) {
        super(message);
        this.kind = kind;
    }

    public Kind kind() {
        return kind;
    }

    public enum Kind { INVALID, MISSING, TOO_LARGE }
}
