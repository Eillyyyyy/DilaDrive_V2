package com.diladrive.mapper;

import com.diladrive.dto.NotificationView;
import com.diladrive.model.Notification;
import org.springframework.stereotype.Component;

@Component
public class NotificationMapper {
    public NotificationView view(Notification notification) {
        var readAt = notification.getReadAt();
        return new NotificationView(notification.getId(), notification.getType(), notification.getTitle(),
                notification.getDescription(), notification.getCreatedAt(), readAt != null, readAt,
                notification.getTargetRoute());
    }
}
