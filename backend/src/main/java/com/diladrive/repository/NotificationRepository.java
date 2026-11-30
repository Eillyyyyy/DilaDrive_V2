package com.diladrive.repository;

import java.time.Instant;
import java.util.UUID;
import com.diladrive.model.Notification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface NotificationRepository extends Repository<Notification, UUID> {
    <S extends Notification> S save(S notification);

    Page<Notification> findByAccountIdOrderByCreatedAtDescIdDesc(UUID accountId, Pageable pageable);
    long countByAccountIdAndReadAtIsNull(UUID accountId);
    boolean existsByAccountIdAndId(UUID accountId, UUID id);

    @Modifying
    @Query("""
            update Notification n set n.readAt = :readAt
            where n.account.id = :accountId and n.id = :id and n.readAt is null
            """)
    int markUnreadAsRead(UUID accountId, UUID id, Instant readAt);
}
