package com.diladrive.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import com.diladrive.model.Customer.CustomerType;
import com.diladrive.model.Customer.VerificationStatus;

public record AccountDetails(AccountView account, CustomerView customer, DriverView driver) {
    public record CustomerView(CustomerType type, String companyName, String companyRegNo, String companyAddress,
                               String contactPerson, VerificationStatus verificationStatus, UUID verifiedBy,
                               Instant verifiedAt, String rejectionReason) {}
    public record DriverView(String licenceNumber, LocalDate licenceExpiryDate) {}
}
