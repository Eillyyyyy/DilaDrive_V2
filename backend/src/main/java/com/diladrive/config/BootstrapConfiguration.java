package com.diladrive.config;

import com.diladrive.service.SuperAdminBootstrapService;

import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration(proxyBeanMethods = false)
class BootstrapConfiguration {
    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    ApplicationRunner bootstrapSuperAdmin(SuperAdminBootstrapService service, Environment environment) {
        return args -> service.initialize(
                environment.getProperty("DILADRIVE_SUPER_ADMIN_EMAIL"),
                environment.getProperty("DILADRIVE_SUPER_ADMIN_PASSWORD"));
    }
}
