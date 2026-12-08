import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../controllers/session_controller.dart';
import '../../models/api_models.dart';
import '../../routes/destinations.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/dd.dart';
import 'bookings.dart';
import 'documents.dart';

/// Customer Home: greeting header, "Where to?", quotations needing a
/// response (only when there are any) and upcoming bookings.
class CustomerHome extends StatelessWidget {
  const CustomerHome(this.session,
      {required this.onBook,
      required this.corporate,
      this.unread = 0,
      this.onNotifications,
      this.onBookings,
      super.key});

  final SessionController session;
  final VoidCallback onBook;
  final bool corporate;
  final int unread;
  final VoidCallback? onNotifications;
  final VoidCallback? onBookings;

  @override
  Widget build(BuildContext context) {
    final repo = session.repository;
    final profile = object(session.profile['customer']);
    final account = object(session.profile['account']);
    final status = profile['verificationStatus'];

    final whereTo = DdCard(
      onTap: onBook,
      padding: const EdgeInsets.all(16),
      semanticLabel: 'Where to? Book an airport or city transfer',
      child: Row(children: [
        const DdIcon(DdIconData.search, size: 22, color: AppColors.accent),
        const SizedBox(width: 12),
        Expanded(
            child:
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Where to?',
              style: AppText.bold
                  .copyWith(fontSize: 16, color: AppColors.primary)),
          Text('Book an airport or city transfer',
              style: AppText.sm.copyWith(color: AppColors.muted)),
        ])),
        const SizedBox(width: 12),
        const DdIcon(DdIconData.chevron, size: 20, color: AppColors.muted),
      ]),
    );

    final verification = status == 'VERIFIED'
        ? null
        : status == 'REJECTED'
            ? DdAlert(
                text(profile['rejectionReason'],
                    'Your account verification was rejected.'),
                title: 'Verification rejected',
                icon: DdIconData.info,
                kind: DdAlertKind.bad)
            : const DdAlert('An administrator is reviewing your account.',
                title: 'Verification pending', icon: DdIconData.clock);

    Future<void> open(Widget screen, VoidCallback reload) async {
      await Navigator.push<void>(
          context, MaterialPageRoute(builder: (_) => screen));
      if (context.mounted) reload();
    }

    return AnnotatedRegion<SystemUiOverlayStyle>(
        value: const SystemUiOverlayStyle(
          statusBarColor: Colors.transparent,
          statusBarIconBrightness: Brightness.light,
          statusBarBrightness: Brightness.dark,
        ),
        child: Column(children: [
          DdOceanHeader(
              overline: greeting(),
              title: text(account['fullName'], 'DilaDrive'),
              unread: unread,
              onNotifications: onNotifications ?? () {}),
          Stack(
            clipBehavior: Clip.none,
            children: [
              const Positioned(
                left: 0,
                right: 0,
                top: 0,
                height: 40,
                child: ColoredBox(color: AppColors.primary),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                child: whereTo,
              ),
            ],
          ),
          Expanded(
            child: RemoteView<(ApiPage, List<Json>)>(
              load: () async {
                final results = await Future.wait<Object>([
                  repo.page('/bookings',
                      {'from': dateOnly(malaysiaNow()), 'size': '20'}),
                  repo.actionableQuotations(),
                ]);
                return (results[0] as ApiPage, results[1] as List<Json>);
              },
              loading: const DdBody([DdLoading()]),
              error: (error, retry) =>
                  DdBody([DdErrorBanner(error, onRetry: retry)]),
              builder: (context, result, reload) {
                final (upcomingPage, quotes) = result;
                final upcoming = upcomingPage.items
                    .where((booking) => isUpcoming(booking, DateTime.now()))
                    .toList()
                  ..sort((a, b) => DateTime.parse(a['pickupAt'] as String)
                      .compareTo(DateTime.parse(b['pickupAt'] as String)));
                return RefreshIndicator(
                  onRefresh: () async => reload(),
                  child: DdBody([
                    if (verification != null) verification,
                    if (quotes.isNotEmpty)
                      DdStack(gap: 8, [
                        const DdSectionLabel('Action needed'),
                        for (final quote in quotes)
                          _QuoteCard(quote,
                              onTap: () => open(
                                  QuotationDetail(repo, quote['id'] as String),
                                  reload)),
                      ]),
                    DdStack(gap: 10, [
                      DdSectionLabel('Upcoming',
                          trailing: onBookings == null
                              ? null
                              : DdLink('All bookings', onPressed: onBookings)),
                      if (upcoming.isEmpty)
                        const DdEmpty('No upcoming bookings.'),
                      for (final booking in upcoming)
                        _UpcomingCard(booking,
                            onTap: () => open(
                                BookingDetail(repo, booking['id'] as String,
                                    corporate: corporate),
                                reload)),
                    ]),
                  ], physics: const AlwaysScrollableScrollPhysics()),
                );
              },
            ),
          ),
        ]));
  }
}

class _QuoteCard extends StatelessWidget {
  const _QuoteCard(this.quote, {required this.onTap});
  final Json quote;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final booking = object(quote['booking']);
    final route = booking.isEmpty
        ? text(quote['bookingReference'])
        : '${placeName(object(booking['pickup'])['address'])} to '
            '${placeName(object(booking['dropoff'])['address'])}';
    return DdCard(
      onTap: onTap,
      child: DdStack(gap: 8, [
        Row(children: [
          Expanded(
              child: Text('Quotation ready to review', style: AppText.bold)),
          const SizedBox(width: 12),
          DdBadge('Issued', tone: statusTone('ISSUED')),
        ]),
        Text('${quotationNumberOf(quote)} · $route',
            style: AppText.sm.copyWith(color: AppColors.muted)),
        Row(children: [
          Expanded(
              child: Text(
                  quote['validUntil'] == null
                      ? text(quote['bookingReference'])
                      : 'Valid until ${longDate(quote['validUntil'])}',
                  style: AppText.sm)),
          Text(money(quote['amount']),
              style: AppText.bold.copyWith(fontFeatures: AppText.num)),
        ]),
      ]),
    );
  }
}

class _UpcomingCard extends StatelessWidget {
  const _UpcomingCard(this.booking, {required this.onTap});
  final Json booking;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final resource = object(booking['assignedResource']);
    final driver = resource['driverName'] as String?;
    return DdCard(
      onTap: onTap,
      child: DdStack(gap: 12, [
        Row(children: [
          Expanded(
              child: Text(shortWhen(booking['pickupAt']), style: AppText.bold)),
          const SizedBox(width: 12),
          DdBadge(statusLabel(booking['status']),
              tone: statusTone(booking['status'])),
        ]),
        DdRoute(
            pickup: placeName(object(booking['pickup'])['address']),
            dropoff: placeName(object(booking['dropoff'])['address'])),
        if (driver != null) ...[
          const DdRule(),
          Row(children: [
            DdAvatar(driver, size: 36),
            const SizedBox(width: 10),
            Expanded(
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                  Text(driver, style: AppText.bold.copyWith(fontSize: 14)),
                  // Bookings carry the plate only; the vehicle model is not exposed.
                  if (resource['registrationNumber'] != null)
                    Text(text(resource['registrationNumber']),
                        style: AppText.xs.copyWith(color: AppColors.muted)),
                ])),
          ]),
        ],
      ]),
    );
  }
}
