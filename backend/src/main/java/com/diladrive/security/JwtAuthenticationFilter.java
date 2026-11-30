package com.diladrive.security;

import java.io.IOException;
import java.util.List;

import com.diladrive.model.Account.Role;
import com.diladrive.service.ActiveAccountService;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.web.filter.OncePerRequestFilter;

public final class JwtAuthenticationFilter extends OncePerRequestFilter {
    private final JwtVerifier verifier;
    private final ActiveAccountService accounts;
    private final AuthenticationEntryPoint entryPoint;
    private final RevokedTokens revoked;

    public JwtAuthenticationFilter(JwtVerifier verifier, ActiveAccountService accounts, AuthenticationEntryPoint entryPoint,
                            RevokedTokens revoked) {
        this.verifier = verifier;
        this.accounts = accounts;
        this.entryPoint = entryPoint;
        this.revoked = revoked;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null) {
            try {
                if (!header.regionMatches(true, 0, "Bearer ", 0, 7)) {
                    throw new BadCredentialsException("Invalid bearer token");
                }
                var session = verifier.verify(header.substring(7));
                if (revoked.contains(session.tokenId())) {
                    throw new BadCredentialsException("Invalid bearer token");
                }
                var id = session.accountId();
                Role role = accounts.findRole(id)
                        .orElseThrow(() -> new BadCredentialsException("Invalid bearer token"));
                var authorities = role == Role.SUPER_ADMIN
                        ? List.of(new SimpleGrantedAuthority("ROLE_SUPER_ADMIN"), new SimpleGrantedAuthority("ROLE_ADMIN"))
                        : List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
                var context = SecurityContextHolder.createEmptyContext();
                var authentication = UsernamePasswordAuthenticationToken.authenticated(id, null, authorities);
                authentication.setDetails(session);
                context.setAuthentication(authentication);
                SecurityContextHolder.setContext(context);
            } catch (AuthenticationException exception) {
                SecurityContextHolder.clearContext();
                entryPoint.commence(request, response, exception);
                return;
            }
        }
        chain.doFilter(request, response);
    }
}
