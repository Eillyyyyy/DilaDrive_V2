package com.diladrive.config;

import java.sql.SQLException;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;

@Configuration(proxyBeanMethods = false)
class DatabaseConfiguration {
    @Bean
    FlywayMigrationStrategy developmentMigration(@Value("${diladrive.scheduling.buffer-minutes}") int bufferMinutes,
                                                  Environment environment) {
        if (bufferMinutes < 0) {
            throw new IllegalArgumentException("DILADRIVE_BUFFER_MINUTES must be nonnegative");
        }

        boolean localProfile = environment.acceptsProfiles(Profiles.of("local"));
        return flyway -> {
            try (var connection = flyway.getConfiguration().getDataSource().getConnection();
                 var statement = connection.createStatement();
                 var database = statement.executeQuery("SELECT current_database()")) {
                database.next();
                String name = database.getString(1);
                if (!name.matches("diladrive_v2_dev(?:_[a-z0-9_]+)?")
                        && !(localProfile && name.equals("diladrive_v2"))) {
                    throw new IllegalStateException("Use diladrive_v2 with the local profile or a dedicated diladrive_v2_dev database");
                }
                if (connection.getMetaData().getDatabaseMajorVersion() < 14) {
                    throw new IllegalStateException("DilaDrive V2 requires PostgreSQL 14 or newer");
                }
            } catch (SQLException exception) {
                throw new IllegalStateException("Could not verify the Phase 2 PostgreSQL database", exception);
            }
            flyway.migrate();
        };
    }
}
