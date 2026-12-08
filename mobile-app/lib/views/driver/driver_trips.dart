import 'package:flutter/material.dart';
import '../../models/api_models.dart';
import '../../repositories/transport_repository.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/dd.dart';
import '../shared/trips.dart';

/// Driver Home: date and vehicle header, the trip in progress (or the next
/// assigned trip) with its one allowed next action, and the next pickup.
class DriverHome extends StatefulWidget {
  const DriverHome(this.repo,
      {required this.name, this.unread = 0, this.onNotifications, super.key});
  final TransportRepository repo;
  final String name;
  final int unread;
  final VoidCallback? onNotifications;

  @override
  State<DriverHome> createState() => _DriverHomeState();
}

class _DriverHomeState extends State<DriverHome> {
  bool busy = false;

  Future<List<ApiPage>> load() => Future.wait([
        widget.repo.page('/trips', {'scope': 'ACTIVE', 'size': '5'}),
        widget.repo.page('/trips', {'scope': 'UPCOMING', 'size': '5'}),
      ]);

  /// Records the next milestone after the same confirmation as Trip details.
  Future<void> advance(Json trip, String next, VoidCallback reload) async {
    if (busy) return;
    final label = tripActionLabel(next);
    // The modal confirmation blocks a second tap; busy covers the request.
    final accepted = await confirm(context, '$label?',
        'The server will record the milestone time and update trip progress.',
        action: 'Confirm');
    if (!mounted || !accepted || busy) return;
    setState(() => busy = true);
    try {
      await widget.repo.advanceTrip(trip['id'] as String, next);
      if (mounted) reload();
    } catch (error) {
      if (mounted) {
        notify(context, error);
        if (error is ApiFailure && [403, 404, 409].contains(error.status)) {
          reload();
        }
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => RemoteView<List<ApiPage>>(
        load: load,
        loading: _frame(null, const [DdLoading()]),
        error: (error, retry) =>
            _frame(null, [DdErrorBanner(error, onRetry: retry)]),
        builder: (context, pages, reload) {
          final active = pages[0].items;
          final upcoming = pages[1].items;
          final working =
              active.where((trip) => trip['status'] != 'ASSIGNED').firstOrNull;
          final assigned = [
            ...upcoming.where((trip) => trip['status'] == 'ASSIGNED'),
            ...active.where((trip) => trip['status'] == 'ASSIGNED'),
          ];
          final main = working ?? assigned.firstOrNull;
          final nextPickup =
              assigned.where((trip) => trip['id'] != main?['id']).firstOrNull;
          return RefreshIndicator(
            onRefresh: () async => reload(),
            child: _frame(vehicleLine(main?['vehicle']), [
              if (main == null)
                DdCard(
                    padding: const EdgeInsets.all(16),
                    child: DdStack(gap: 4, [
                      Text('No trips assigned', style: AppText.bold),
                      Text(
                          'Confirmed trips appear here and in your notifications.',
                          style: AppText.sm.copyWith(color: AppColors.muted)),
                    ]))
              else
                _TripCard(main,
                    active: working != null,
                    busy: busy,
                    onAdvance: (next) => advance(main, next, reload),
                    onProof: () =>
                        _openProof(context, widget.repo, main, reload),
                    onOpen: () =>
                        _openTrip(context, widget.repo, main, reload)),
              if (nextPickup != null)
                DdStack(gap: 8, [
                  const DdSectionLabel('Next pickup'),
                  DdCard(
                    onTap: () =>
                        _openTrip(context, widget.repo, nextPickup, reload),
                    child: DdStack(gap: 8, [
                      Row(children: [
                        Expanded(
                            child: Text(shortWhen(nextPickup['pickupAt']),
                                style: AppText.bold)),
                        const SizedBox(width: 12),
                        DdBadge(statusLabel(nextPickup['status']),
                            tone: statusTone(nextPickup['status'])),
                      ]),
                      Text(
                          '${placeName(nextPickup['pickupAddress'])} to '
                          '${placeName(nextPickup['dropoffAddress'])}',
                          style: AppText.sm),
                    ]),
                  ),
                ]),
            ]),
          );
        },
      );

  Widget _frame(String? vehicle, List<Widget> children) => Column(children: [
        DdOceanHeader(
            overline: dayHeading(malaysiaNow()),
            title: widget.name,
            subtitle: vehicle,
            unread: widget.unread,
            onNotifications: widget.onNotifications ?? () {}),
        Expanded(child: DdBody(overlap: 34, gap: 16, children)),
      ]);
}

class _TripCard extends StatelessWidget {
  const _TripCard(this.trip,
      {required this.active,
      required this.busy,
      required this.onAdvance,
      required this.onProof,
      required this.onOpen});
  final Json trip;
  final bool active;
  final bool busy;
  final ValueChanged<String> onAdvance;
  final VoidCallback onProof;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final status = text(trip['status']);
    final next = nextTripStatus(status);
    final flight = object(trip['flight']);
    final rider = object(trip['customer']);
    final passengers = trip['passengers'];
    final chips = [
      if (rider['name'] != null) text(rider['name']),
      if (passengers is num)
        '$passengers passenger${passengers == 1 ? '' : 's'}',
      ...luggageItems(trip['luggage']),
    ];
    // Completing needs the proof photo first (Proof of service).
    final needsProof = next == 'COMPLETED' && trip['proofAvailable'] != true;
    return DdCard(
      padding: const EdgeInsets.all(16),
      child: DdStack(gap: 14, [
        Row(children: [
          Expanded(child: DdSectionLabel(active ? 'Active trip' : 'Next trip')),
          DdBadge(active ? 'In Progress' : statusLabel(status),
              tone: statusTone(active ? 'IN_PROGRESS' : status)),
        ]),
        DdRoute(
            pickup: placeName(trip['pickupAddress']),
            pickupDetail: 'Pickup · ${clockTime(trip['pickupAt'])}',
            dropoff: placeName(trip['dropoffAddress']),
            dropoffDetail:
                flight['number'] == null ? null : 'Flight ${flight['number']}'),
        if (chips.isNotEmpty)
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final chip in chips) DdChip(chip),
          ]),
        if (active)
          Text('Current step: ${tripStepLabel(status)}',
              style: AppText.sm.copyWith(color: AppColors.muted))
        else
          Text(shortWhen(trip['pickupAt']),
              style: AppText.sm.copyWith(color: AppColors.muted)),
        if (next != null)
          DdButton(needsProof ? 'Add proof of service' : tripActionLabel(next),
              large: true,
              busy: busy,
              onPressed:
                  busy ? null : (needsProof ? onProof : () => onAdvance(next))),
        DdLink('View trip details', onPressed: onOpen),
      ]),
    );
  }
}

Future<void> _openTrip(BuildContext context, TransportRepository repo,
    Json trip, VoidCallback refresh,
    {bool historical = false}) async {
  await Navigator.push<void>(
      context,
      MaterialPageRoute(
          builder: (_) => TripDetail(
                repo,
                trip['id'] as String,
                driver: true,
                historical: historical,
              )));
  if (context.mounted) refresh();
}

/// A trip card on the Trips and History boards: a time or reference line
/// with the badge, the route, and one muted detail line.
class DriverTripCard extends StatelessWidget {
  const DriverTripCard(this.trip,
      {required this.onTap, this.history = false, super.key});
  final Json trip;
  final VoidCallback onTap;
  final bool history;

  @override
  Widget build(BuildContext context) {
    final rider = object(trip['customer']);
    final passengers = trip['passengers'];
    final pickupAt = trip['pickupAt'];
    final soon = isMytToday(pickupAt) || trip['status'] != 'ASSIGNED';
    final top = history
        ? '${text(trip['bookingReference'])} · ${dayMonth(pickupAt)}'
        : isMytToday(pickupAt)
            ? clockTime(pickupAt)
            : shortWhen(pickupAt);
    final detail = history
        ? [
            'Pickup ${clockTime(pickupAt)}',
            if (trip['proofAvailable'] == true) 'Proof uploaded',
          ]
        // As on the board: who to meet for today's trips, what to load
        // for later ones.
        : [
            text(trip['bookingReference']),
            if (soon && rider['name'] != null) text(rider['name']),
            if (passengers is num)
              '$passengers passenger${passengers == 1 ? '' : 's'}',
            if (!soon) ...luggageItems(trip['luggage']),
          ];
    return DdCard(
      onTap: onTap,
      semanticLabel: text(trip['bookingReference']),
      child: DdStack(gap: history ? 8 : 10, [
        Row(children: [
          Expanded(
              child: Text(top,
                  style: history
                      ? AppText.xs.copyWith(
                          color: AppColors.muted, fontFeatures: AppText.num)
                      : AppText.bold.copyWith(fontFeatures: AppText.num))),
          const SizedBox(width: 12),
          tripBadge(trip['status']),
        ]),
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(
              '${placeName(trip['pickupAddress'])} to '
              '${placeName(trip['dropoffAddress'])}',
              style: AppText.bold),
          Text(detail.join(' · '),
              style: AppText.sm.copyWith(color: AppColors.muted)),
        ]),
      ]),
    );
  }
}

/// Driver Trips (Today and Upcoming) and, with [history], Driver History
/// grouped by month. Reference and status filters sit behind the header
/// search button, as on Bookings.
class DriverTrips extends StatefulWidget {
  const DriverTrips(this.repo, {this.history = false, super.key});
  final TransportRepository repo;
  final bool history;
  @override
  State<DriverTrips> createState() => _DriverTripsState();
}

class _DriverTripsState extends State<DriverTrips> {
  /// Today lists every open trip (the ACTIVE scope), so a trip that started
  /// before midnight is not lost; Upcoming is the UPCOMING scope.
  String scope = 'ACTIVE';
  String reference = '';
  String? status;
  int? page;
  // Owned by the screen: the sheet's closing animation still reads it.
  final search = TextEditingController();

  bool get filtered => reference.isNotEmpty || status != null;

  @override
  void dispose() {
    search.dispose();
    super.dispose();
  }

  Future<ApiPage> load() async {
    final query = {
      'scope': widget.history ? 'COMPLETED' : scope,
      'page': '${page ?? 0}',
      if (reference.isNotEmpty) 'reference': reference,
      if (status != null) 'status': status!,
    };
    final first = await widget.repo.page('/trips', query);
    if (!widget.history || page != null || !first.hasNext) return first;
    return widget.repo.page(
        '/trips', {...query, 'page': '${(first.total - 1) ~/ first.size}'});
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
                        Text(widget.history ? 'Search history' : 'Search trips',
                            style: AppText.header.copyWith(fontSize: 17)),
                        DdTextField(
                            label: 'Booking reference',
                            controller: search,
                            icon: DdIconData.search,
                            hint: 'e.g. BK-2026-0014',
                            textInputAction: TextInputAction.search,
                            onSubmitted: (_) => Navigator.pop(sheet, true)),
                        if (!widget.history) ...[
                          const DdLabel('Trip status'),
                          Wrap(spacing: 8, runSpacing: 8, children: [
                            for (final value in const [
                              null,
                              'ASSIGNED',
                              'ON_THE_WAY',
                              'ARRIVED_PICKUP',
                              'PICKED_UP',
                              'ARRIVED_DESTINATION'
                            ])
                              DdChip(
                                  value == null
                                      ? 'All active'
                                      : tripStepLabel(value),
                                  selected: chosen == value,
                                  onTap: () => update(() => chosen = value)),
                          ]),
                        ],
                        DdButtonRow([
                          DdButton('Clear', kind: DdButtonKind.secondary,
                              onPressed: () {
                            search.clear();
                            chosen = null;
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
        page = null;
      });
    }
  }

  void open(Json trip, VoidCallback reload) =>
      _openTrip(context, widget.repo, trip, reload, historical: widget.history);

  @override
  Widget build(BuildContext context) => Column(children: [
        DdHeader(widget.history ? 'History' : 'Trips',
            onBack: null,
            trailing: SizedBox(
              // The 44px target overlaps the header padding, so the bar
              // keeps the board's height.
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
            child: RemoteView<ApiPage>(
          key: ValueKey((scope, reference, status, page)),
          load: load,
          loading: _frame(const [DdLoading()]),
          error: (error, retry) =>
              _frame([DdErrorBanner(error, onRetry: retry)]),
          builder: (context, data, reload) {
            final items = widget.history ? data.items.reversed : data.items;
            final List<Widget> cards;
            if (widget.history) {
              cards = [];
              String? month;
              for (final trip in items) {
                final heading = monthHeading(trip['pickupAt']);
                if (heading != month) {
                  cards.add(Padding(
                      padding: EdgeInsets.only(top: month == null ? 0 : 6),
                      child: DdSectionLabel(heading)));
                  month = heading;
                }
                cards.add(DriverTripCard(trip,
                    history: true, onTap: () => open(trip, reload)));
              }
            } else {
              final now = scope == 'ACTIVE'
                  ? items
                      .where((trip) =>
                          trip['status'] != 'ASSIGNED' ||
                          isMytToday(trip['pickupAt']))
                      .toList()
                  : items.toList();
              final later = items.where((trip) => !now.contains(trip)).toList();
              cards = [
                for (final trip in now)
                  DriverTripCard(trip, onTap: () => open(trip, reload)),
                if (later.isNotEmpty)
                  Padding(
                      padding: EdgeInsets.only(top: now.isEmpty ? 0 : 6),
                      child: const DdSectionLabel('Later')),
                for (final trip in later)
                  DriverTripCard(trip, onTap: () => open(trip, reload)),
              ];
            }
            final newer = widget.history ? data.hasNext : data.page > 0;
            final older = widget.history ? data.page > 0 : data.hasNext;
            return RefreshIndicator(
              onRefresh: () async => reload(),
              child: _frame([
                if (filtered)
                  Wrap(spacing: 8, runSpacing: 8, children: [
                    if (reference.isNotEmpty) DdChip(reference, selected: true),
                    if (status != null)
                      DdChip(tripStepLabel(status), selected: true),
                    DdChip('Clear filters',
                        onTap: () => setState(() {
                              reference = '';
                              status = null;
                              page = null;
                            })),
                  ]),
                if (data.items.isEmpty)
                  DdEmpty(widget.history
                      ? 'No completed trips found.'
                      : 'No assigned trips found.'),
                ...cards,
                if (newer || older)
                  DdButtonRow([
                    if (newer)
                      DdButton(widget.history ? 'Newer page' : 'Previous page',
                          small: true,
                          kind: DdButtonKind.secondary,
                          onPressed: () => setState(() =>
                              page = data.page + (widget.history ? 1 : -1))),
                    if (older)
                      DdButton(widget.history ? 'Older page' : 'Next page',
                          small: true,
                          kind: DdButtonKind.secondary,
                          onPressed: () => setState(() =>
                              page = data.page + (widget.history ? -1 : 1))),
                  ]),
              ]),
            );
          },
        )),
      ]);

  Widget _frame(List<Widget> children) => DdBody(gap: 12, [
        if (!widget.history)
          DdSegmented<String>(
              segments: const [('ACTIVE', 'Today'), ('UPCOMING', 'Upcoming')],
              selected: scope,
              onChanged: (value) => setState(() {
                    scope = value;
                    page = null;
                  })),
        ...children,
      ]);
}

Future<void> _openProof(BuildContext context, TransportRepository repo,
    Json trip, VoidCallback refresh) async {
  await Navigator.push<bool>(
      context, MaterialPageRoute(builder: (_) => ProofOfService(repo, trip)));
  if (context.mounted) refresh();
}
