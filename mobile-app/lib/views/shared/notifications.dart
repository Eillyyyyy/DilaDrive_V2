import 'package:flutter/material.dart';
import '../../models/api_models.dart';
import '../../repositories/transport_repository.dart';
import '../../routes/destinations.dart';
import '../../widgets/common.dart';

class Notifications extends StatefulWidget {
  const Notifications(this.repo,
      {required this.customer,
      required this.corporate,
      required this.onRead,
      super.key});
  final TransportRepository repo;
  final bool customer, corporate;
  final VoidCallback onRead;
  @override
  State<Notifications> createState() => _NotificationsState();
}

class _NotificationsState extends State<Notifications> {
  int page = 0;
  bool busy = false;
  Future<void> open(Json item, VoidCallback reload) async {
    if (busy) return;
    setState(() => busy = true);
    try {
      if (item['read'] != true) {
        await widget.repo.read(item['id'] as String);
        widget.onRead();
      }
      if (!mounted) return;
      final dest = notificationDestination(
          item['targetRoute'] as String?, widget.repo,
          customer: widget.customer, corporate: widget.corporate);
      if (dest != null) {
        await Navigator.push(
            context, MaterialPageRoute<void>(builder: (_) => dest));
      }
      if (mounted) reload();
    } catch (e) {
      if (mounted) notify(context, e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Notifications')),
      body: RemoteView<ApiPage>(
          key: ValueKey(page),
          load: () => widget.repo.page('/notifications', {'page': '$page'}),
          builder: (context, data, reload) => Content([
                if (data.items.isEmpty) const Text('No notifications yet.'),
                for (final item in data.items)
                  Card(
                      child: ListTile(
                          leading: Icon(item['read'] == true
                              ? Icons.notifications_none
                              : Icons.mark_email_unread_outlined),
                          title: Text(text(item['title']),
                              style: TextStyle(
                                  fontWeight: item['read'] == true
                                      ? FontWeight.normal
                                      : FontWeight.bold)),
                          subtitle: Text(
                              '${text(item['message'])}\n${malaysiaDisplay(item['createdAt'])}'),
                          trailing: item['targetRoute'] == null
                              ? null
                              : const Icon(Icons.chevron_right),
                          isThreeLine: true,
                          onTap: busy ? null : () => open(item, reload))),
                if (page > 0)
                  OutlinedButton(
                      onPressed: () => setState(() => page--),
                      child: const Text('Previous page')),
                if (data.hasNext)
                  OutlinedButton(
                      onPressed: () => setState(() => page++),
                      child: const Text('Next page')),
              ])));
}
