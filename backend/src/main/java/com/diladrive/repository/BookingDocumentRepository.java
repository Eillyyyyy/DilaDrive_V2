package com.diladrive.repository;

import java.util.UUID;
import java.math.BigDecimal;

import com.diladrive.model.Booking;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface BookingDocumentRepository extends Repository<Booking, UUID> {
    @Query(value = """
            SELECT EXISTS(SELECT 1 FROM quotation WHERE booking_id=:id
                UNION ALL SELECT 1 FROM purchase_order WHERE booking_id=:id)
            """, nativeQuery = true)
    boolean hasDocuments(UUID id);

    @Query(value="SELECT EXISTS(SELECT 1 FROM quotation WHERE booking_id=:id AND status='APPROVED')", nativeQuery=true)
    boolean hasApprovedQuotation(UUID id);

    @Query(value="SELECT EXISTS(SELECT 1 FROM quotation WHERE booking_id=:id AND status='APPROVED' AND amount=:fare)",
            nativeQuery=true)
    boolean hasMatchingApprovedQuotation(UUID id, BigDecimal fare);

    @Query(value="""
            SELECT EXISTS(SELECT 1 FROM purchase_order p LEFT JOIN quotation q ON q.id=p.quotation_id
                WHERE p.booking_id=:id AND p.amount=:fare
                  AND (p.quotation_id IS NULL OR (q.status='APPROVED' AND q.amount=:fare)))
            """, nativeQuery=true)
    boolean hasMatchingPurchaseOrder(UUID id, BigDecimal fare);
}
