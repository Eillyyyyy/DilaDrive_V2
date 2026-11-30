package com.diladrive.config;

import com.diladrive.service.RoutingService;

import com.diladrive.exception.ServiceProblem;
import java.time.Clock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods=false)
class RoutingConfiguration {
    @Bean
    @ConditionalOnMissingBean
    RoutingService unavailableRouting() {
        return (pickup, dropoff) -> {
            throw new ServiceProblem(ServiceProblem.Kind.UNAVAILABLE,
                    "Trusted road routing is not configured. Ask the system administrator to enable an approved routing provider");
        };
    }

    @Bean
    @ConditionalOnMissingBean
    Clock bookingClock() {
        return Clock.systemUTC();
    }
}
