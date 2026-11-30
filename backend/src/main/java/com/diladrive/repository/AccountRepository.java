package com.diladrive.repository;

import java.util.Optional;
import java.util.UUID;

import com.diladrive.model.Account;
import com.diladrive.model.Account.Role;
import com.diladrive.model.Account.Status;
import com.diladrive.model.Customer.VerificationStatus;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

public interface AccountRepository extends Repository<Account, UUID> {
    Optional<Account> findByEmail(String email);
    Optional<Account> findById(UUID id);
    java.util.List<Account> findByRoleInAndStatus(java.util.Collection<Role> roles, Status status);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Account a where a.id = :id")
    Optional<Account> findForUpdate(@Param("id") UUID id);
    @Query("""
            select a from Account a
            where (:privileged = true or a.id = :actor or a.role not in ('ADMIN', 'SUPER_ADMIN'))
              and (:role is null or a.role = :role)
              and (:status is null or a.status = :status)
              and (:verification is null or exists (select c from Customer c
                  where c.accountId = a.id and c.verificationStatus = :verification))
              and (lower(a.fullName) like :pattern escape '!' or lower(a.email) like :pattern escape '!'
                  or lower(a.phone) like :pattern escape '!')
            """)
    Page<Account> search(UUID actor, boolean privileged, Role role, Status status,
                         VerificationStatus verification, String pattern, Pageable pageable);
    <S extends Account> S saveAndFlush(S account);
    @Query("select a.role from Account a where a.id = :id and a.status = :status")
    Optional<Role> findRoleByIdAndStatus(@Param("id") UUID id, @Param("status") Status status);
}
