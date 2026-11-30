package com.diladrive.controller;

import com.diladrive.service.AuthService;
import com.diladrive.dto.LoginRequest;
import com.diladrive.dto.TokenResponse;

import com.diladrive.security.JwtVerifier.Session;
import jakarta.validation.Valid;
import com.diladrive.dto.LogoutRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
class AuthController {
    private final AuthService auth;

    AuthController(AuthService auth) {
        this.auth = auth;
    }

    @PostMapping("/login")
    ResponseEntity<TokenResponse> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(auth.login(request));
    }

    @PostMapping("/logout")
    ResponseEntity<Void> logout(Authentication authentication,
                                @Valid @RequestBody(required = false) LogoutRequest request) {
        auth.logout((Session) authentication.getDetails(), request == null ? null : request.deviceToken());
        return ResponseEntity.noContent().build();
    }

}
