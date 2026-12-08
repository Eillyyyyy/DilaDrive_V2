package com.diladrive.service;

import java.time.Instant;
import java.util.Locale;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReferenceNumbers {
    public enum Type { BK, QT, INV, RCT }

    private static final Pattern QUOTATION = Pattern.compile("(QT-[0-9]{2}-[0-9]{4,})(?:-R[0-9]{2,})?");

    private final JdbcTemplate db;

    public ReferenceNumbers(JdbcTemplate db) {
        this.db = db;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public String next(Type type, Instant createdAt) {
        int year = createdAt.atZone(BookingPlan.ZONE).getYear();
        long sequence = db.queryForObject("SELECT public.next_diladrive_reference_number(?, ?)",
                Long.class, type.name(), year);
        return String.format(Locale.ROOT, "%s-%02d-%04d", type, year % 100, sequence);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public String quotation(String previousNumber, int revision, Instant createdAt) {
        if (previousNumber == null) return next(Type.QT, createdAt);
        var previous = QUOTATION.matcher(previousNumber);
        // Legacy versions retain their issued numbers. The first new revision establishes the short base.
        var base = previous.matches() ? previous.group(1) : next(Type.QT, createdAt);
        return base + String.format(Locale.ROOT, "-R%02d", revision - 1);
    }
}
