import 'package:flutter/material.dart';
import '../../models/api_models.dart';
import '../../repositories/transport_repository.dart';
import '../../routes/destinations.dart';
import '../../widgets/common.dart';
import '../../widgets/dd.dart';

/// Notifications inbox: Today and Earlier groups, Mark all read.
class Notifications extends StatefulWidget {
  const Notifications(this.repo,
      {required this.customer,
      required this.onRead,
      this.onVerification,
      this.onBack,
      this.corporate = false,
      this.embedded = false,
      super.key});
  final TransportRepository repo;
  final bool customer, embedded, corporate;
  final VoidCallback? onVerification;

  /// The tab version goes back to Home; a pushed inbox pops.
  final VoidCallback? onBack;
  final VoidCallback onRead;
  @override
  State<Notifications> createState() => _NotificationsState();
}

class _NotificationsState extends State<Notifications> {
  int page = 0;
  bool busy = false;
  ApiPage? loaded;
  VoidCallback? reloadList;

  Future<void> open(Json item, VoidCallback reload) async {
    if (busy) return;
    setState(() => busy = true);
    try {
      if (item['read'] != true) {
        await widget.repo.read(item['id'] as String);
        widget.onRead();
      }
      if (!mounted) return;
      final target = item['targetRoute'] as String?;
      final destination = notificationDestination(target, widget.repo,
          customer: widget.customer, corporate: widget.corporate);
      if (destination != null) {
        await Navigator.push<void>(
            context, MaterialPageRoute(builder: (_) => destination));
      } else if (widget.onVerification != null &&
          ((target == '/accounts/me' || target == '/profile') ||
              (target == null &&
                  text(item['type']).contains('VERIFICATION')))) {
        widget.onVerification!();
      } else if (target != null) {
        notify(context, 'This notification has no available destination.');
      }
      if (mounted) reload();
    } catch (e) {
      if (mounted) notify(context, e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  /// The API marks one notification at a time, so this marks each unread
  /// item on the loaded page.
  Future<void> markAllRead() async {
    final unread = [
      for (final item in loaded?.items ?? <Json>[])
        if (item['read'] != true) item['id'] as String
    ];
    if (busy || unread.isEmpty) return;
    setState(() => busy = true);
    try {
      for (final id in unread) {
        await widget.repo.read(id);
      }
    } catch (e) {
      if (mounted) notify(context, e);
    } finally {
      widget.onRead();
      if (mounted) {
        setState(() => busy = false);
        reloadList?.call();
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final hasUnread =
        loaded?.items.any((item) => item['read'] != true) ?? false;
    final header = DdHeader('Notifications',
        onBack: widget.onBack,
        trailing: hasUnread
            ? DdLink('Mark all read', onPressed: busy ? null : markAllRead)
            : null);
    final list = RemoteView<ApiPage>(
        key: ValueKey(page),
        load: () async {
          final data = await widget.repo.notifications(page);
          // The header action depends on the loaded page.
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (mounted) setState(() => loaded = data);
          });
          return data;
        },
        loading: const DdLoading(),
        error: (error, retry) => DdBody([DdErrorBanner(error, onRetry: retry)]),
        builder: (context, data, reload) {
          reloadList = reload;
          final now = DateTime.now();
          final today = [
            for (final item in data.items)
              if (_sameMytDay(item['createdAt'], now)) item
          ];
          final earlier = [
            for (final item in data.items)
              if (!_sameMytDay(item['createdAt'], now)) item
          ];
          Widget group(List<Json> items) => DdCard(
              padding: EdgeInsets.zero,
              child: Column(children: [
                for (var i = 0; i < items.length; i++)
                  DdNotificationRow(
                      icon: _icon(items[i]['type'], customer: widget.customer),
                      title: text(items[i]['title']),
                      message: text(items[i]['message'], ''),
                      time: _when(items[i]['createdAt'], now),
                      unread: items[i]['read'] != true,
                      last: i == items.length - 1,
                      onTap: busy ? null : () => open(items[i], reload)),
              ]));
          return RefreshIndicator(
            onRefresh: () async => reload(),
            child: DdBody(gap: 10, [
              if (data.items.isEmpty) const DdEmpty('No notifications yet.'),
              if (today.isNotEmpty) ...[
                const DdSectionLabel('Today'),
                group(today),
              ],
              if (earlier.isNotEmpty) ...[
                Padding(
                    padding: EdgeInsets.only(top: today.isEmpty ? 0 : 6),
                    child: const DdSectionLabel('Earlier')),
                group(earlier),
              ],
              if (page > 0 || data.hasNext)
                Row(children: [
                  if (page > 0)
                    Expanded(
                        child: DdButton('Newer',
                            small: true,
                            kind: DdButtonKind.secondary,
                            onPressed: () => setState(() => page--))),
                  if (page > 0 && data.hasNext) const SizedBox(width: 10),
                  if (data.hasNext)
                    Expanded(
                        child: DdButton('Older',
                            small: true,
                            kind: DdButtonKind.secondary,
                            onPressed: () => setState(() => page++))),
                ]),
            ]),
          );
        });
    final body = Column(children: [header, Expanded(child: list)]);
    return widget.embedded ? body : Scaffold(body: body);
  }
}

bool _sameMytDay(Object? stamp, DateTime now) {
  final date = DateTime.tryParse('${stamp ?? ''}');
  if (date == null) return false;
  return dateOnly(malaysiaNow(date)) == dateOnly(malaysiaNow(now));
}

/// `10 min ago` within the hour, `06:01` today, otherwise `29 Nov`.
String _when(Object? stamp, DateTime now) {
  final date = DateTime.tryParse('${stamp ?? ''}');
  if (date == null) return '';
  final age = now.difference(date);
  if (!age.isNegative && age.inMinutes < 1) return 'Just now';
  if (!age.isNegative && age.inMinutes < 60) return '${age.inMinutes} min ago';
  if (_sameMytDay(stamp, now)) return clockTime(stamp);
  final full = longDate(stamp);
  return malaysiaNow(date).year == malaysiaNow(now).year
      ? full.substring(0, full.lastIndexOf(' '))
      : full;
}

DdIconData _icon(Object? type, {required bool customer}) =>
    switch (text(type, '')) {
      'ACCOUNT_VERIFICATION' => DdIconData.shield,
      'DRIVER_REMOVED' || 'TRIP_REASSIGNED' => DdIconData.arrowRight,
      'BOOKING_APPROVED' => DdIconData.check,
      'DRIVER_ASSIGNED' when customer => DdIconData.check,
      'INVOICE_GENERATED' || 'RECEIPT_GENERATED' => DdIconData.invoice,
      final t when t.startsWith('QUOTATION') || t.startsWith('PURCHASE') =>
        DdIconData.quote,
      final t when t.startsWith('TRIP') || t == 'DRIVER_ASSIGNED' =>
        DdIconData.trips,
      final t when t.startsWith('BOOKING') => DdIconData.calendar,
      _ => DdIconData.bell,
    };
