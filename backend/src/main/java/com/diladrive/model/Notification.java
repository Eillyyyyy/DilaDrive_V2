package com.diladrive.model;

import java.time.Instant;


import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.SourceType;

@Entity
@Table(name = "notification")
public class Notification extends UuidEntity {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "account_id", nullable = false)
    private Account account;

    @Column(name = "title", nullable = false, columnDefinition = "text")
    private String title;

    @Column(name = "description", nullable = false, columnDefinition = "text")
    private String description;

    @Column(name = "type", nullable = false, columnDefinition = "text")
    private String type;

    @Column(name = "target_route", columnDefinition = "text")
    private String targetRoute;

    @Column(name = "read_at")
    private Instant readAt;

    @CreationTimestamp(source = SourceType.DB)
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected Notification() {
    }

    public Notification(Account account, String type, String title, String description) {
        this.account = account;
        this.type = type;
        this.title = title;
        this.description = description;
    }

    public Notification(Account account, String type, String title, String description, String targetRoute) {
        this(account, type, title, description);
        this.targetRoute = targetRoute;
    }

    public String getType() { return type; }
    public String getTitle() { return title; }
    public String getDescription() { return description; }
    public String getTargetRoute() { return targetRoute; }
    public Instant getReadAt() { return readAt; }
    public Instant getCreatedAt() { return createdAt; }
}
