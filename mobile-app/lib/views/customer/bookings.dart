import 'package:flutter/material.dart';
import '../../models/api_models.dart';
import '../../repositories/transport_repository.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/dd.dart';
import '../shared/trips.dart';
import 'booking_form.dart';
import 'documents.dart';

/// Bookings tab: Upcoming and Past, with the reference search and status
/// filter behind the header search button.
class Bookings extends StatefulWidget {
  const Bookings(this.repo, {required this.corporate, super.key});
  final TransportRepository repo;
  final bool corporate;
  @override
  State<Bookings> createState() => _BookingsState();
}

class _BookingsState extends State<Bookings> {
  String reference = '';
  String status = '';
  bool past = false;
  int page = 0;

  bool get filtered => reference.isNotEmpty || status.isNotEmpty;
  // Owned by the screen: the sheet's closing animation still reads it.
  final search = TextEditingController();

  @override
  void dispose() {
    search.dispose();
    super.dispose();
  }

  Future<void> filter() async {
    search.text = reference;
    var chosen = status;
    final apply = await showModalBottomSheet<bool>(
        context: context,
        isScrollControlled: true,
        builder: (sheet) => StatefulBuilder(
            builder: (sheet, update) => Padding(
                  padding: EdgeInsets.only(
                      bottom: MediaQuery.viewInsetsOf(sheet).bottom),
                  child: SafeArea(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
                      child: DdStack(gap: 14, [
                        Text('Search bookings',
                            style: AppText.header.copyWith(fontSize: 17)),
                        DdTextField(
                            label: 'Booking reference',
                            controller: search,
                            icon: DdIconData.search,
                            hint: 'e.g. BK-2026-0014',
                            textInputAction: TextInputAction.search,
                            onSubmitted: (_) => Navigator.pop(sheet, true)),
                        const DdLabel('Status'),
                        Wrap(spacing: 8, runSpacing: 8, children: [
                          for (final value in [
                            '',
                            'PENDING',
                            'ASSIGNED',
                            'IN_PROGRESS',
                            'COMPLETED',
                            'CANCELLED',
                            'REJECTED'
                          ])
                            DdChip(value.isEmpty ? 'All' : statusLabel(value),
                                selected: chosen == value,
                                onTap: () => update(() => chosen = value)),
                        ]),
                        DdButtonRow([
                          DdButton('Clear', kind: DdButtonKind.secondary,
                              onPressed: () {
                            search.clear();
                            chosen = '';
                            Navigator.pop(sheet, true);
                          }),
                          DdButton('Apply',
                              onPressed: () => Navigator.pop(sheet, true)),
                        ]),
                      ]),
                    ),
                  ),
                )));
    if (apply == true && mounted) {
      setState(() {
        reference = search.text.trim();
        status = chosen;
        page = 0;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final day = dateOnly(malaysiaNow());
    return Column(children: [
      DdHeader('Bookings',
          trailing: SizedBox(
            // The 44px target overlaps the header padding, so the bar keeps
            // the board's height.
            width: 44,
            height: 28,
            child: OverflowBox(
              maxHeight: 44,
              child: DdIconButton(DdIconData.search,
                  label: filtered
                      ? 'Search and filter, active'
                      : 'Search and filter',
                  color: AppColors.primary,
                  dot: filtered,
                  dotBorder: AppColors.surface,
                  onPressed: filter),
            ),
          )),
      Expanded(
        child: RemoteView<(ApiPage, Set<Object?>)>(
            key: ValueKey((past, status, reference, page)),
            load: () async {
              final results = await Future.wait<Object>([
                widget.repo.page('/bookings', {
                  past ? 'to' : 'from': day,
                  'page': '$page',
                  if (reference.isNotEmpty) 'reference': reference,
                  if (status.isNotEmpty) 'status': status
                }),
                _awaitingQuotes(),
              ]);
              return (results[0] as ApiPage, results[1] as Set<Object?>);
            },
            loading: _frame(const [DdLoading()]),
            error: (error, retry) =>
                _frame([DdErrorBanner(error, onRetry: retry)]),
            builder: (context, result, reload) {
              final (data, quoted) = result;
              final items = data.items.where((item) {
                final pickup = DateTime.tryParse(text(item['pickupAt'], ''));
                return pickup != null &&
                    past == !pickup.isAfter(DateTime.now());
              }).toList();
              return RefreshIndicator(
                onRefresh: () async => reload(),
                child: _frame([
                  if (filtered)
                    Wrap(spacing: 8, runSpacing: 8, children: [
                      if (reference.isNotEmpty)
                        DdChip(reference, selected: true),
                      if (status.isNotEmpty)
                        DdChip(statusLabel(status), selected: true),
                      DdChip('Clear filters',
                          onTap: () => setState(() {
                                reference = '';
                                status = '';
                                page = 0;
                              })),
                    ]),
                  if (items.isEmpty)
                    DdEmpty(
                        past ? 'No past bookings.' : 'No upcoming bookings.'),
                  for (final item in items)
                    BookingTile(item,
                        quotationWaiting: item['status'] == 'PENDING' &&
                            quoted.contains(item['id']), onTap: () async {
                      await Navigator.push(
                          context,
                          MaterialPageRoute<void>(
                              builder: (_) => BookingDetail(
                                  widget.repo, item['id'] as String,
                                  corporate: widget.corporate)));
                      if (context.mounted) reload();
                    }),
                  if (page > 0 || data.hasNext)
                    DdButtonRow([
                      if (page > 0)
                        DdButton('Previous page',
                            small: true,
                            kind: DdButtonKind.secondary,
                            onPressed: () => setState(() => page--)),
                      if (data.hasNext)
                        DdButton('Next page',
                            small: true,
                            kind: DdButtonKind.secondary,
                            onPressed: () => setState(() => page++)),
                    ]),
                ]),
              );
            }),
      ),
    ]);
  }

  /// Bookings with an issued quotation, for the "waiting for approval" note.
  Future<Set<Object?>> _awaitingQuotes() async {
    try {
      final quotes =
          await widget.repo.page('/business-documents', {'type': 'QUOTATION'});
      return {
        for (final quote in quotes.items)
          if (quote['status'] == 'ISSUED') quote['bookingId']
      };
    } catch (_) {
      // The note is a hint; the list still shows without it.
      return {};
    }
  }

  Widget _frame(List<Widget> children) => DdBody(gap: 12, [
        DdSegmented<bool>(
            segments: const [(false, 'Upcoming'), (true, 'Past')],
            selected: past,
            onChanged: (value) => setState(() {
                  past = value;
                  page = 0;
                })),
        ...children,
      ]);
}

/// A booking card in the Bookings list.
class BookingTile extends StatelessWidget {
  const BookingTile(this.booking,
      {required this.onTap, this.quotationWaiting = false, super.key});
  final Json booking;
  final VoidCallback onTap;
  final bool quotationWaiting;
  @override
  Widget build(BuildContext context) {
    final category = object(booking['category'])['name'];
    return DdCard(
      onTap: onTap,
      child: DdStack(gap: 10, [
        Row(children: [
          Expanded(
              child: Text(bookingReferenceOf(booking),
                  style: AppText.xs.copyWith(
                      color: AppColors.muted, fontFeatures: AppText.num))),
          DdBadge(statusLabel(booking['status']),
              tone: statusTone(booking['status'])),
        ]),
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(
              '${placeName(object(booking['pickup'])['address'])} to '
              '${placeName(object(booking['dropoff'])['address'])}',
              style: AppText.bold),
          Text(
              [shortWhen(booking['pickupAt']), if (category != null) category]
                  .join(' · '),
              style: AppText.sm.copyWith(color: AppColors.muted)),
        ]),
        if (quotationWaiting)
          const DdAlert('Quotation waiting for your approval',
              icon: DdIconData.quote,
              kind: DdAlertKind.warn,
              padding: EdgeInsets.symmetric(horizontal: 10, vertical: 8)),
      ]),
    );
  }
}

/// Booking detail ("Booking in progress" board): trip progress, route and
/// details, driver and fare, then the booking's documents and actions.
class BookingDetail extends StatefulWidget {
  const BookingDetail(this.repo, this.id, {required this.corporate, super.key});
  final TransportRepository repo;
  final String id;
  final bool corporate;
  @override
  State<BookingDetail> createState() => _BookingDetailState();
}

class _BookingDetailState extends State<BookingDetail> {
  bool busy = false;
  Json? loaded;
  String get route => '/bookings/${widget.id}';
  Future<(Json, Json?)> load() async {
    final booking = await widget.repo.get(route);
    Json? trip;
    if (['ASSIGNED', 'IN_PROGRESS', 'COMPLETED'].contains(booking['status'])) {
      final results =
          await widget.repo.page('/trips', {'bookingId': widget.id});
      for (final item in results.items) {
        if (item['bookingId'] == widget.id) trip = item;
      }
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() => loaded = booking);
    });
    return (booking, trip);
  }

  Future<void> cancel(VoidCallback reload) async {
    if (busy) return;
    if (!await confirm(context, 'Cancel booking?',
            'The reservation hold will be released.',
            action: 'Cancel booking') ||
        !mounted) {
      return;
    }
    setState(() => busy = true);
    try {
      await widget.repo.send('POST', '$route/cancel');
      if (mounted) {
        notify(context, 'Booking cancelled.');
        reload();
      }
    } catch (error) {
      if (mounted) notify(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  void open(Widget screen) =>
      Navigator.push(context, MaterialPageRoute<void>(builder: (_) => screen));

  @override
  Widget build(BuildContext context) {
    final status = loaded?['status'];
    return Scaffold(
      appBar: DdHeader(bookingReferenceOf(loaded ?? {}, 'Booking details'),
          compact: true,
          trailing: status == null
              ? null
              : DdBadge(statusLabel(status), tone: statusTone(status))),
      body: RemoteView<(Json, Json?)>(
          load: load,
          loading: const DdLoading(),
          error: (error, retry) =>
              DdBody([DdErrorBanner(error, onRetry: retry)]),
          builder: (context, pair, reload) {
            final (booking, trip) = pair;
            final resource = object(booking['assignedResource']);
            final pickup = text(object(booking['pickup'])['address'], '');
            final dropoff = text(object(booking['dropoff'])['address'], '');
            final flight = object(booking['flight'])['number'];
            final dropDetail = [
              placeDetail(dropoff),
              if (flight != null) 'Flight $flight'
            ].where((part) => part.isNotEmpty).join(' · ');
            final luggage = luggageItems(booking['luggage']);
            final vehicle = trip == null
                ? text(resource['registrationNumber'], '')
                : vehicleLine(trip['vehicle']) ??
                    text(resource['registrationNumber'], '');
            return RefreshIndicator(
              onRefresh: () async => reload(),
              child: DdBody(gap: 12, [
                if (booking['status'] == 'REJECTED')
                  DdAlert(
                      text(booking['rejectionReason'],
                          'This booking was rejected.'),
                      title: 'Booking rejected',
                      icon: DdIconData.info,
                      kind: DdAlertKind.bad),
                if (trip != null)
                  DdCard(
                      child: DdStack(gap: 12, [
                    const DdSectionLabel('Trip progress'),
                    DdTimeline(tripSteps(trip)),
                  ])),
                DdCard(
                    child: DdStack(gap: 10, [
                  DdRoute(
                      pickup: placeName(pickup),
                      pickupDetail: placeDetail(pickup),
                      dropoff: placeName(dropoff),
                      dropoffDetail: dropDetail),
                  const DdRule(),
                  DdKeyValue('Pickup', shortWhen(booking['pickupAt'])),
                  DdKeyValue('Passengers', text(booking['passengers'])),
                  DdKeyValue(
                      'Luggage', luggage.isEmpty ? 'None' : luggage.join(', ')),
                  if (booking['specialRequest'] != null)
                    DdKeyValue(
                        'Special requests', text(booking['specialRequest'])),
                ])),
                if (resource['driverName'] != null)
                  DdCard(
                      child: Row(children: [
                    DdAvatar(text(resource['driverName'])),
                    const SizedBox(width: 10),
                    Expanded(
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                          Text(text(resource['driverName']),
                              style: AppText.bold),
                          if (vehicle.isNotEmpty)
                            Text(vehicle,
                                style: AppText.sm
                                    .copyWith(color: AppColors.muted)),
                        ])),
                  ])),
                DdCard(
                    child: DdStack(gap: 8, [
                  _fare('Estimated base fare', booking['estimatedFare']),
                  if (trip?['finalFare'] != null)
                    _fare('Final fare', trip!['finalFare'], strong: true),
                ])),
                DdCard(
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  child: Column(children: [
                    if (trip != null)
                      DdListRow(
                          icon: DdIconData.trips,
                          label: 'Trip details',
                          onTap: () => open(TripDetail(
                              widget.repo, trip['id'] as String,
                              driver: false, corporate: widget.corporate))),
                    DdListRow(
                        icon: DdIconData.quote,
                        label: 'Quotations',
                        onTap: () => open(Quotations(widget.repo, widget.id))),
                    DdListRow(
                        icon: DdIconData.file,
                        label: 'Business documents',
                        onTap: () => open(Documents(widget.repo,
                            corporate: widget.corporate,
                            bookingId: widget.id,
                            reference: bookingReferenceOf(booking)))),
                  ]),
                ),
                if (booking['status'] == 'PENDING')
                  DdStack(gap: 8, [
                    DdButton('Edit booking',
                        onPressed: busy
                            ? null
                            : () async {
                                final updated = await Navigator.push<bool>(
                                    context,
                                    MaterialPageRoute(
                                        builder: (_) => BookingForm(widget.repo,
                                            corporate: widget.corporate,
                                            existing: booking)));
                                if (context.mounted && updated == true) {
                                  reload();
                                }
                              }),
                    DdButton('Cancel booking',
                        kind: DdButtonKind.danger,
                        busy: busy,
                        onPressed: busy ? null : () => cancel(reload)),
                  ]),
              ]),
            );
          }),
    );
  }

  Widget _fare(String label, Object? amount, {bool strong = false}) =>
      Row(children: [
        Expanded(
            child: Text(label,
                style: AppText.body.copyWith(
                    color: strong ? AppColors.text : AppColors.muted))),
        Text(money(amount),
            style: AppText.bold.copyWith(fontFeatures: AppText.num)),
      ]);
}
