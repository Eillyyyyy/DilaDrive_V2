package com.diladrive.dto;

import java.time.LocalDate;
import com.diladrive.model.Account.Role;
import com.diladrive.util.AccountEmail;
import com.diladrive.model.Customer.CustomerType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

public final class AccountInput {
    private AccountInput() {}

    public record Identity(@NotBlank @Email @Size(max = 255) String email,
                           @NotBlank @Size(min = 12, max = 72) String password,
                           @NotBlank String fullName, @Size(max = 30) String phone) {
        public Identity {
            if (email != null) email = AccountEmail.normalize(email);
        }
    }

    public record Registration(@NotNull @Valid Identity identity, @NotNull @Valid CustomerProfile customer) {}
    public record StaffCreation(@NotNull @Valid Identity identity, @NotNull Role role, @Valid DriverProfile driver) {}

    public record CustomerProfile(@NotNull CustomerType type, String companyName, String companyRegNo,
                                  String companyAddress, String contactPerson) {}

    public record DriverProfile(@NotBlank @Size(max = 30) String icNumber,
                                @NotBlank String licenceNumber,
                                @NotNull LocalDate licenceExpiryDate) {}

    public record Update(String fullName, @Size(max = 30) String phone, @Valid CompanyDetails customer,
                         @Valid DriverLicence driver) {}

    public record CompanyDetails(String companyName, String companyRegNo, String companyAddress, String contactPerson) {}

    public record DriverLicence(@NotBlank String licenceNumber, @NotNull LocalDate licenceExpiryDate) {}

    public record Verification(@NotNull Decision decision, String reason) {}

    public enum Decision { VERIFIED, REJECTED }
}
