package com.diladrive.repository;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import com.diladrive.model.Booking;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface BusinessDocumentRepository extends Repository<Booking, UUID> {
    String DOCUMENTS = """
        WITH documents AS (
            SELECT 'QUOTATION' AS type, q.id, q.booking_id AS "bookingId", q.number AS reference,
                   q.amount, q.issued_at AS "documentAt",
                   CASE WHEN q.status='ISSUED' AND q.valid_until<=:now THEN 'EXPIRED' ELSE q.status END AS status
            FROM quotation q WHERE NOT :customerView OR q.status<>'DRAFT'
            UNION ALL
            SELECT 'PURCHASE_ORDER', p.id, p.booking_id, p.reference, p.amount, p.recorded_at, NULL
            FROM purchase_order p
            UNION ALL
            SELECT 'INVOICE', i.id, t.booking_id, i.number, i.amount, i.issued_at, NULL
            FROM invoice i JOIN trip t ON t.id=i.trip_id
            UNION ALL
            SELECT 'RECEIPT', r.id, t.booking_id, r.number, r.amount_received, r.issued_at, NULL
            FROM receipt r JOIN invoice i ON i.id=r.invoice_id JOIN trip t ON t.id=i.trip_id
        )
        """;
    String FILTER = """
        FROM documents d JOIN booking b ON b.id=d."bookingId"
        WHERE (CAST(:customer AS uuid) IS NULL OR b.customer_id=:customer)
          AND (CAST(:type AS text) IS NULL OR d.type=:type)
          AND (CAST(:bookingId AS uuid) IS NULL OR b.id=:bookingId)
          AND (lower(b.reference) LIKE :reference ESCAPE '!'
               OR lower(b.legacy_reference) LIKE :reference ESCAPE '!')
          AND lower(d.reference) LIKE :documentReference ESCAPE '!'
          AND (CAST(:fromDate AS timestamptz) IS NULL OR d."documentAt">=:fromDate)
          AND (CAST(:untilDate AS timestamptz) IS NULL OR d."documentAt"<:untilDate)
        """;

    @Query(value = DOCUMENTS + """
            SELECT d.*, b.reference AS "bookingReference"
            """ + FILTER + """
            ORDER BY d."documentAt" DESC NULLS LAST, d.type, d.id
            """, countQuery = DOCUMENTS + "SELECT count(*) " + FILTER, nativeQuery = true)
    Page<Row> search(UUID customer, boolean customerView, String type, String reference, String documentReference, UUID bookingId,
                     Instant fromDate, Instant untilDate, Instant now, Pageable pageable);

    interface Row {
        String getType();
        UUID getId();
        UUID getBookingId();
        String getBookingReference();
        String getReference();
        BigDecimal getAmount();
        Instant getDocumentAt();
        String getStatus();
    }
}
