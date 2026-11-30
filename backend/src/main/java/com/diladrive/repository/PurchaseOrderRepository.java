package com.diladrive.repository;

import java.util.UUID;
import com.diladrive.model.PurchaseOrder;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrder, UUID> {
    boolean existsByBookingId(UUID bookingId);
}
