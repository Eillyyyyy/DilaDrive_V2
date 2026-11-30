package com.diladrive.repository;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class DeviceLogoutRepository {
    private final JdbcTemplate db;

    public DeviceLogoutRepository(JdbcTemplate db) {
        this.db = db;
    }

    public void revoke(UUID accountId, String deviceToken) {
        db.update("""
                UPDATE device_token SET revoked_at = now(), updated_at = now()
                WHERE account_id = ? AND token = ? AND revoked_at IS NULL
                """, accountId, deviceToken);
    }
}
