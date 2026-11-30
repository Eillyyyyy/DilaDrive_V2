package com.diladrive.repository;

import java.util.UUID;
import com.diladrive.model.Receipt;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReceiptRepository extends JpaRepository<Receipt, UUID> {
    boolean existsByInvoiceId(UUID invoiceId);
}
