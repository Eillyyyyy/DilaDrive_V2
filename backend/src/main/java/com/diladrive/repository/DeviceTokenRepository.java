package com.diladrive.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Device registrations in the existing device_token table. Token values are never logged. */
@Repository
public class DeviceTokenRepository {
    private static final String ELIGIBLE_DEVICES = """
            FROM device_token d JOIN account a ON a.id = d.account_id
            WHERE d.account_id = ? AND d.revoked_at IS NULL AND d.platform = 'ANDROID'
              AND a.status = 'ACTIVE' AND a.role IN ('CUSTOMER', 'DRIVER')
            """;

    private final JdbcTemplate db;

    public DeviceTokenRepository(JdbcTemplate db) {
        this.db = db;
    }

    /**
     * Registers the token for the account. A token already registered to another account moves to
     * this one, so future delivery checks use the current owner.
     */
    public void register(UUID accountId, String token, String platform) {
        db.update("""
                INSERT INTO device_token(account_id, token, platform, revoked_at, updated_at)
                VALUES (?, ?, ?, NULL, now())
                ON CONFLICT (token) DO UPDATE
                SET account_id = EXCLUDED.account_id, platform = EXCLUDED.platform,
                    revoked_at = NULL, updated_at = now()
                """, accountId, token, platform);
    }

    /** Revokes the token only when the account owns it. */
    public int revokeOwned(UUID accountId, String token) {
        return db.update("""
                UPDATE device_token SET revoked_at = now(), updated_at = now()
                WHERE account_id = ? AND token = ? AND revoked_at IS NULL
                """, accountId, token);
    }

    /** Candidate Android tokens of an active Customer or Driver. */
    public List<String> deliverable(UUID accountId) {
        return db.queryForList("SELECT d.token " + ELIGIBLE_DEVICES + " ORDER BY d.updated_at DESC",
                String.class, accountId);
    }

    /** Checks the current registration immediately before a candidate is sent. */
    public boolean isDeliverable(UUID accountId, String token) {
        return Boolean.TRUE.equals(db.queryForObject(
                "SELECT EXISTS (SELECT 1 " + ELIGIBLE_DEVICES + " AND d.token = ?)",
                Boolean.class, accountId, token));
    }
}
