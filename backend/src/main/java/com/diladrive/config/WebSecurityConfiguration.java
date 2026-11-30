package com.diladrive.config;

import com.diladrive.security.JwtAuthenticationFilter;
import com.diladrive.security.JwtVerifier;
import com.diladrive.security.RevokedTokens;

import java.io.IOException;

import com.diladrive.service.ActiveAccountService;
import com.fasterxml.jackson.databind.ObjectMapper;

import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;

@Configuration(proxyBeanMethods = false)
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@EnableMethodSecurity
class WebSecurityConfiguration {
    @Bean
    JwtVerifier jwtVerifier(@Value("${diladrive.security.jwt.secret-base64}") String secret,
                            @Value("${diladrive.security.jwt.issuer}") String issuer,
                            @Value("${diladrive.security.jwt.audience}") String audience) {
        return new JwtVerifier(secret, issuer, audience);
    }

    @Bean
    SecurityFilterChain apiSecurity(HttpSecurity http, JwtVerifier verifier, ActiveAccountService accounts,
                                    ObjectMapper json, RevokedTokens revoked) throws Exception {
        AuthenticationEntryPoint entryPoint = (request, response, exception) -> {
            response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
            writeProblem(json, response, HttpStatus.UNAUTHORIZED, "An active account and valid bearer token are required");
        };

        return http
                .csrf(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(errors -> errors.authenticationEntryPoint(entryPoint)
                        .accessDeniedHandler((request, response, exception) ->
                                writeProblem(json, response, HttpStatus.FORBIDDEN, "Access denied")))
                .authorizeHttpRequests(requests -> requests.dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/accounts/register").permitAll()
                        .anyRequest().authenticated())
                .addFilterBefore(new JwtAuthenticationFilter(verifier, accounts, entryPoint, revoked),
                        AnonymousAuthenticationFilter.class)
                .build();
    }

    private static void writeProblem(ObjectMapper json, HttpServletResponse response, HttpStatus status,
                                     String detail) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        json.writeValue(response.getOutputStream(), ProblemDetail.forStatusAndDetail(status, detail));
    }
}
