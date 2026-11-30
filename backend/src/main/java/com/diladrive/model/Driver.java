package com.diladrive.model;

import java.time.LocalDate;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.MapsId;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "driver")
public class Driver {
    @Id
    @Column(name = "account_id")
    private UUID accountId;

    @MapsId
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "account_id", nullable = false)
    private Account account;

    @Column(name = "ic_number", nullable = false, unique = true, length = 30)
    private String icNumber;

    @Column(name = "ic_image_url", nullable = false, columnDefinition = "text")
    private String icImageUrl;

    @Column(name = "licence_number", nullable = false, columnDefinition = "text")
    private String licenceNumber;

    @Column(name = "licence_image_url", nullable = false, columnDefinition = "text")
    private String licenceImageUrl;

    @Column(name = "licence_expiry_date", nullable = false)
    private LocalDate licenceExpiryDate;

    protected Driver() {
    }

    public String getLicenceNumber() { return licenceNumber; }
    public LocalDate getLicenceExpiryDate() { return licenceExpiryDate; }
    public String getIcImageKey() { return icImageUrl; }
    public String getLicenceImageKey() { return licenceImageUrl; }
    public UUID getAccountId() { return accountId; }
    public Account getAccount() { return account; }

    public Driver(Account account, String ic, String icKey, String licence, String licenceKey, LocalDate expiry) {
        this.account = account;
        this.icNumber = ic;
        this.icImageUrl = icKey;
        updateLicence(licence, licenceKey, expiry);
    }

    public void updateLicence(String number, String key, LocalDate expiry) {
        licenceNumber = number;
        licenceImageUrl = key;
        licenceExpiryDate = expiry;
    }
}
