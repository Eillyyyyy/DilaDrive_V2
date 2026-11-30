package com.diladrive.service;

import java.util.UUID;

import com.diladrive.model.Account;
import com.diladrive.model.Customer;
import com.diladrive.repository.AccountRepository;
import com.diladrive.repository.CustomerRepository;
import com.diladrive.exception.ServiceProblem;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;

@Component
public class BookingEligibility {
    private final AccountRepository accounts;
    private final CustomerRepository customers;

    public BookingEligibility(AccountRepository accounts, CustomerRepository customers) {
        this.accounts = accounts;
        this.customers = customers;
    }

    public Customer require(UUID id, boolean lock) {
        var account = (lock ? accounts.findForUpdate(id) : accounts.findById(id))
                .orElseThrow(() -> new AccessDeniedException("Active customer required"));
        if (account.getRole() != Account.Role.CUSTOMER || account.getStatus() != Account.Status.ACTIVE) {
            throw new AccessDeniedException("Active customer required");
        }
        var customer = customers.findById(id).orElseThrow(() -> new AccessDeniedException("Customer profile required"));
        if (customer.getVerificationStatus() != Customer.VerificationStatus.VERIFIED) {
            throw new ServiceProblem(ServiceProblem.Kind.CONFLICT, "Customer verification is required before booking");
        }
        return customer;
    }
}
