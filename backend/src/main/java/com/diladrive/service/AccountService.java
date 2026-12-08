package com.diladrive.service;

import com.diladrive.exception.AccountConflictException;
import com.diladrive.exception.AccountInputException;
import com.diladrive.exception.AccountNotFoundException;

import java.util.UUID;
import java.time.Instant;

import com.diladrive.dto.AccountInput.*;
import com.diladrive.dto.AccountView;
import com.diladrive.dto.AccountDetails;
import com.diladrive.dto.AccountPage;
import com.diladrive.model.Account;
import com.diladrive.model.Account.Role;
import com.diladrive.model.Account.Status;
import com.diladrive.model.Customer;
import com.diladrive.model.Customer.VerificationStatus;
import com.diladrive.model.Driver;
import com.diladrive.mapper.AccountMapper;
import com.diladrive.repository.AccountRepository;
import com.diladrive.repository.CustomerRepository;
import com.diladrive.repository.DriverRepository;
import com.diladrive.model.Notification;
import com.diladrive.repository.NotificationRepository;
import com.diladrive.storage.PrivateFiles;
import com.diladrive.util.SearchPattern;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import static com.diladrive.service.AccountRules.optional;

@Service
public class AccountService {
    private final AccountRepository accounts;
    private final CustomerRepository customers;
    private final DriverRepository drivers;
    private final AccountMapper mapper;
    private final PasswordEncoder passwords;
    private final NotificationRepository notifications;
    private final PrivateFiles files;
    private final ApplicationEventPublisher events;

    public AccountService(AccountRepository accounts, CustomerRepository customers, DriverRepository drivers,
                          AccountMapper mapper, PasswordEncoder passwords, NotificationRepository notifications,
                          PrivateFiles files, ApplicationEventPublisher events) {
        this.accounts = accounts;
        this.customers = customers;
        this.drivers = drivers;
        this.mapper = mapper;
        this.passwords = passwords;
        this.notifications = notifications;
        this.files = files;
        this.events = events;
    }

    @Transactional
    public AccountView register(Registration request) {
        var profile = request.customer();
        AccountRules.validateCustomer(profile);
        Account account = create(request.identity(), Role.CUSTOMER);
        customers.save(new Customer(account, profile.type(), optional(profile.companyName()),
                optional(profile.companyRegNo()), optional(profile.companyAddress()), optional(profile.contactPerson())));
        return mapper.summary(account);
    }

    @Transactional
    public AccountView createStaff(UUID actor, StaffCreation request, MultipartFile icImage, MultipartFile licenceImage) {
        AccountRules.requireStaffCreation(activeRole(actor), request.role());
        var profile = request.driver();
        if (request.role() == Role.DRIVER) {
            AccountRules.validateDriver(profile);
        } else if (profile != null || icImage != null || licenceImage != null) {
            throw new AccountInputException("Driver profile applies only to driver accounts");
        }
        Account account = create(request.identity(), request.role());
        if (profile != null) {
            drivers.save(new Driver(account, profile.icNumber().strip(), files.saveImage(icImage),
                    profile.licenceNumber().strip(), files.saveImage(licenceImage), profile.licenceExpiryDate()));
        }
        return mapper.summary(account);
    }

    private Role activeRole(UUID actor) {
        return accounts.findRoleByIdAndStatus(actor, Status.ACTIVE)
                .orElseThrow(() -> new AccessDeniedException("Active account required"));
    }

    @Transactional(readOnly = true)
    public AccountDetails view(UUID actor, UUID id) {
        Role role = activeRole(actor);
        AccountRules.requireView(role, actor, id);
        Account account = find(id);
        if (role == Role.ADMIN && !actor.equals(id) && AccountRules.isAdmin(account.getRole())) {
            throw new AccountNotFoundException();
        }
        return details(account);
    }

    @Transactional(readOnly = true)
    public AccountPage list(UUID actor, String search, Role filterRole, Status status,
                            VerificationStatus verification, int page, int size) {
        Role role = activeRole(actor);
        if (!AccountRules.isAdmin(role)) {
            throw new AccessDeniedException("Administrator access required");
        }
        var result = accounts.search(actor, role == Role.SUPER_ADMIN, filterRole, status, verification,
                        SearchPattern.contains(search), PageRequest.of(page, size, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("id"))))
                .map(mapper::summary);
        return new AccountPage(result.getContent(), page, size, result.getTotalElements());
    }

    @Transactional
    public AccountDetails update(UUID actor, UUID id, Update request, MultipartFile licenceImage) {
        Role role = activeRole(actor);
        AccountRules.requireView(role, actor, id);
        Account account = lock(id);
        AccountRules.requireUpdate(role, actor, account.getRole(), id);
        if (request.fullName() != null && request.fullName().isBlank()) {
            throw new AccountInputException("Full name must not be blank");
        }
        if (request.customer() != null) {
            updateCustomer(account, request.customer());
        }
        if (request.driver() != null) {
            updateDriver(account, request.driver(), licenceImage);
        } else if (licenceImage != null) {
            throw new AccountInputException("Licence metadata is required when replacing the image");
        }
        account.updateContact(request.fullName() == null ? account.getFullName() : request.fullName().strip(),
                request.phone() == null ? account.getPhone() : optional(request.phone()));
        return details(account);
    }

    private void updateCustomer(Account account, CompanyDetails profile) {
        if (account.getRole() != Role.CUSTOMER) {
            throw new AccountInputException("Company details apply only to customers");
        }
        var customer = customers.findById(account.getId()).orElseThrow(AccountNotFoundException::new);
        AccountRules.validateCustomer(new CustomerProfile(customer.getCustomerType(), profile.companyName(),
                profile.companyRegNo(), profile.companyAddress(), profile.contactPerson()));
        customer.updateCompany(optional(profile.companyName()), optional(profile.companyRegNo()),
                optional(profile.companyAddress()), optional(profile.contactPerson()));
    }

    private void updateDriver(Account account, DriverLicence profile, MultipartFile licenceImage) {
        if (account.getRole() != Role.DRIVER) {
            throw new AccountInputException("Licence details apply only to drivers");
        }
        var driver = drivers.findById(account.getId()).orElseThrow(AccountNotFoundException::new);
        String key = driver.getLicenceImageKey();
        if (licenceImage != null) {
            files.removeAfterCommit(key);
            key = files.saveImage(licenceImage);
        }
        driver.updateLicence(profile.licenceNumber().strip(), key, profile.licenceExpiryDate());
    }

    @Transactional(readOnly = true)
    public PrivateFiles.Image driverImage(UUID actor, UUID id, DriverDocument document) {
        Role role = activeRole(actor);
        if (!(AccountRules.isAdmin(role) || role == Role.DRIVER && actor.equals(id))) {
            throw new AccessDeniedException("Driver document access is not permitted");
        }
        var driver = drivers.findById(id).orElseThrow(AccountNotFoundException::new);
        return files.readImage(document == DriverDocument.IC ? driver.getIcImageKey() : driver.getLicenceImageKey());
    }

    public enum DriverDocument { IC, LICENCE }

    private Account lock(UUID id) {
        return accounts.findForUpdate(id).orElseThrow(AccountNotFoundException::new);
    }

    @Transactional
    public AccountDetails verify(UUID actor, UUID id, Verification request) {
        if (!AccountRules.isAdmin(activeRole(actor))) {
            throw new AccessDeniedException("Administrator access required");
        }
        String reason = AccountRules.verificationReason(request);
        Account account = lock(id);
        if (account.getRole() != Role.CUSTOMER) {
            throw new AccountInputException("Verification applies only to customers");
        }
        var customer = customers.findById(id).orElseThrow(AccountNotFoundException::new);
        if (customer.getVerificationStatus() != VerificationStatus.PENDING) {
            throw new AccountConflictException("Customer verification has already been decided");
        }
        boolean approved = request.decision() == Decision.VERIFIED;
        customer.recordVerification(approved ? VerificationStatus.VERIFIED : VerificationStatus.REJECTED,
                find(actor), Instant.now(), reason);
        Notification saved = notifications.save(new Notification(account, "ACCOUNT_VERIFICATION", "Account verification",
                approved ? "Your customer account was verified." : "Your customer verification was rejected."));
        events.publishEvent(NotificationCreated.of(saved, account.getId()));
        return mapper.details(account, customer, null);
    }

    private Account find(UUID id) {
        return accounts.findById(id).orElseThrow(AccountNotFoundException::new);
    }

    private AccountDetails details(Account account) {
        return mapper.details(account,
                account.getRole() == Role.CUSTOMER ? customers.findById(account.getId()).orElse(null) : null,
                account.getRole() == Role.DRIVER ? drivers.findById(account.getId()).orElse(null) : null);
    }

    private Account create(Identity identity, Role role) {
        AccountRules.validatePassword(identity.password());
        return accounts.saveAndFlush(new Account(identity.email(), passwords.encode(identity.password()),
                identity.fullName().strip(), optional(identity.phone()), role));
    }
}
