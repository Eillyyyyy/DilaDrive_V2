package com.diladrive.mapper;

import com.diladrive.dto.AccountView;
import com.diladrive.dto.AccountDetails;
import com.diladrive.model.Account;
import com.diladrive.model.Customer;
import com.diladrive.model.Driver;
import org.springframework.stereotype.Component;

@Component
public class AccountMapper {
    public AccountDetails details(Account account, Customer customer, Driver driver) {
        var customerView = customer == null ? null : new AccountDetails.CustomerView(customer.getCustomerType(),
                customer.getCompanyName(), customer.getCompanyRegNo(), customer.getCompanyAddress(),
                customer.getContactPerson(), customer.getVerificationStatus(), customer.getVerifiedById(),
                customer.getVerifiedAt(), customer.getRejectionReason());
        var driverView = driver == null ? null : new AccountDetails.DriverView(
                driver.getLicenceNumber(), driver.getLicenceExpiryDate());
        return new AccountDetails(summary(account), customerView, driverView);
    }
    public AccountView summary(Account account) {
        return new AccountView(account.getId(), account.getEmail(), account.getFullName(), account.getPhone(),
                account.getRole(), account.getStatus(), account.getCreatedAt());
    }
}
