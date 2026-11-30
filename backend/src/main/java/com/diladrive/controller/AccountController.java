package com.diladrive.controller;

import java.net.URI;
import java.util.UUID;

import com.diladrive.dto.AccountInput.Registration;
import com.diladrive.dto.AccountInput.StaffCreation;
import com.diladrive.dto.AccountInput.Update;
import com.diladrive.dto.AccountInput.Verification;
import com.diladrive.dto.AccountView;
import com.diladrive.dto.AccountDetails;
import com.diladrive.dto.AccountPage;
import com.diladrive.service.AccountService;
import com.diladrive.service.AccountService.DriverDocument;
import com.diladrive.model.Account.Role;
import com.diladrive.model.Account.Status;
import com.diladrive.model.Customer.VerificationStatus;
import com.diladrive.storage.PrivateImageResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Max;
import org.springframework.http.ResponseEntity;
import org.springframework.http.MediaType;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/accounts")
public class AccountController {
    private final AccountService accounts;

    AccountController(AccountService accounts) {
        this.accounts = accounts;
    }

    @PostMapping("/register")
    ResponseEntity<AccountView> register(@Valid @RequestBody Registration request) {
        return created(accounts.register(request));
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<AccountView> createStaff(@AuthenticationPrincipal UUID actor, @Valid @RequestBody StaffCreation request) {
        return created(accounts.createStaff(actor, request, null, null));
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    ResponseEntity<AccountView> createStaffWithFiles(@AuthenticationPrincipal UUID actor,
            @Valid @RequestPart("account") StaffCreation request, @RequestPart("icImage") MultipartFile ic,
            @RequestPart("licenceImage") MultipartFile licence) {
        return created(accounts.createStaff(actor, request, ic, licence));
    }

    private ResponseEntity<AccountView> created(AccountView account) {
        return ResponseEntity.created(URI.create("/api/accounts/" + account.id())).body(account);
    }

    @GetMapping("/me")
    AccountDetails me(@AuthenticationPrincipal UUID actor) {
        return accounts.view(actor, actor);
    }

    @GetMapping("/{id}")
    AccountDetails view(@AuthenticationPrincipal UUID actor, @PathVariable UUID id) {
        return accounts.view(actor, id);
    }

    @PatchMapping(path = "/me", consumes = MediaType.APPLICATION_JSON_VALUE)
    AccountDetails updateSelf(@AuthenticationPrincipal UUID actor, @Valid @RequestBody Update request) {
        return accounts.update(actor, actor, request, null);
    }

    @PatchMapping(path = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    AccountDetails update(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
                          @Valid @RequestBody Update request) {
        return accounts.update(actor, id, request, null);
    }

    @PatchMapping(path = "/me", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    AccountDetails replaceOwnLicence(@AuthenticationPrincipal UUID actor, @Valid @RequestPart("account") Update request,
            @RequestPart("licenceImage") MultipartFile file) {
        return accounts.update(actor, actor, request, file);
    }

    @PatchMapping(path = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    AccountDetails replaceLicence(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
            @Valid @RequestPart("account") Update request, @RequestPart("licenceImage") MultipartFile file) {
        return accounts.update(actor, id, request, file);
    }

    @GetMapping("/{id}/documents/{document}")
    ResponseEntity<byte[]> driverDocument(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
            @PathVariable DriverDocument document, @RequestParam(defaultValue = "false") boolean download) {
        return PrivateImageResponse.build(accounts.driverImage(actor, id, document),
                document.name().toLowerCase(java.util.Locale.ROOT), download);
    }

    @PostMapping("/{id}/verification")
    AccountDetails verify(@AuthenticationPrincipal UUID actor, @PathVariable UUID id,
                          @Valid @RequestBody Verification request) {
        return accounts.verify(actor, id, request);
    }

    @GetMapping
    AccountPage list(@AuthenticationPrincipal UUID actor,
                     @RequestParam(required = false) String search,
                     @RequestParam(required = false) Role role,
                     @RequestParam(required = false) Status status,
                     @RequestParam(required = false) VerificationStatus verificationStatus,
                     @RequestParam(defaultValue = "0") @Min(0) int page,
                     @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return accounts.list(actor, search, role, status, verificationStatus, page, size);
    }
}
