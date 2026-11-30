package com.diladrive.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class SuperAdminBootstrapRepository {
    private final JdbcTemplate db;

    public SuperAdminBootstrapRepository(JdbcTemplate db) {
        this.db = db;
    }

    public void lockAccountWrites() {
        db.execute("LOCK TABLE account IN SHARE ROW EXCLUSIVE MODE");
    }

    public boolean activeSuperAdminExists() {
        return Boolean.TRUE.equals(db.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM account WHERE role = 'SUPER_ADMIN' AND status = 'ACTIVE')
                """, Boolean.class));
    }

    public boolean insertSuperAdmin(String email, String passwordHash) {
        return db.update("""
                INSERT INTO account (email, password_hash, full_name, role, status)
                VALUES (?, ?, 'Super Admin', 'SUPER_ADMIN', 'ACTIVE')
                ON CONFLICT (email) DO NOTHING
                """, email, passwordHash) == 1;
    }
}
