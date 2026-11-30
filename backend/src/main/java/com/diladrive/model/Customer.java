package com.diladrive.model;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "customer")
public class Customer {
    @Id
    @Column(name = "account_id")
    private UUID accountId;

    @MapsId
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "account_id", nullable = false)
    private Account account;

    @Enumerated(EnumType.STRING)
    @Column(name = "customer_type", nullable = false, length = 20)
    private CustomerType customerType;

    @Column(name = "company_name", columnDefinition = "text")
    private String companyName;

    @Column(name = "company_reg_no", columnDefinition = "text")
    private String companyRegNo;

    @Column(name = "company_address", columnDefinition = "text")
    private String companyAddress;

    @Column(name = "contact_person", columnDefinition = "text")
    private String contactPerson;

    @Enumerated(EnumType.STRING)
    @Column(name = "verification_status", nullable = false, length = 20)
    private VerificationStatus verificationStatus;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "verified_by")
    private Account verifiedBy;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "rejection_reason", columnDefinition = "text")
    private String rejectionReason;

    protected Customer() {
    }

    public Customer(Account account, CustomerType type, String name, String registration,
                    String address, String contact) {
        this.account = account;
        this.customerType = type;
        updateCompany(name, registration, address, contact);
        this.verificationStatus = VerificationStatus.PENDING;
    }

    public void updateCompany(String name, String registration, String address, String contact) {
        companyName = name;
        companyRegNo = registration;
        companyAddress = address;
        contactPerson = contact;
    }

    public void recordVerification(VerificationStatus decision, Account verifier, Instant time, String reason) {
        verificationStatus = decision;
        verifiedBy = verifier;
        verifiedAt = time;
        rejectionReason = reason;
    }

    public CustomerType getCustomerType() { return customerType; }
    public Account getAccount() { return account; }
    public String getCompanyName() { return companyName; }
    public String getCompanyRegNo() { return companyRegNo; }
    public String getCompanyAddress() { return companyAddress; }
    public String getContactPerson() { return contactPerson; }
    public VerificationStatus getVerificationStatus() { return verificationStatus; }
    public UUID getVerifiedById() { return verifiedBy == null ? null : verifiedBy.getId(); }
    public Instant getVerifiedAt() { return verifiedAt; }
    public String getRejectionReason() { return rejectionReason; }

    public enum CustomerType {
        INDIVIDUAL, CORPORATE
    }

    public enum VerificationStatus {
        PENDING, VERIFIED, REJECTED
    }
}
