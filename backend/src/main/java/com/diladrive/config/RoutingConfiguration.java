package com.diladrive.config;

import com.diladrive.service.GeoapifyRoutingService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods=false)
class RoutingConfiguration {
    @Bean
    GeoapifyRoutingService geoapifyRouting(
            @Value("${GEOAPIFY_API_KEY:}") String key,
            @Value("${GEOAPIFY_BASE_URL:https://api.geoapify.com}") String base,
            @Value("${GEOAPIFY_AIRPORT_ZONES:}") String airportZones,
            ObjectMapper json, Clock clock) {
        return new GeoapifyRoutingService(key, base, airportZones, json, clock);
    }

    @Bean
    @ConditionalOnMissingBean
    Clock bookingClock() {
        return Clock.systemUTC();
    }
}
