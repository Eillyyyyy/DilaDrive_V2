import 'dart:async';
import 'package:flutter/material.dart';
import '../../models/api_models.dart';
import '../../repositories/transport_repository.dart';
import '../../services/place_lookup.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/dd.dart';
import 'bookings.dart';
import 'route_picker.dart';

/// Booking flow from the handoff: 1 Route (map first), 2 Trip details with
/// vehicle and fare, then the server's confirmation. The fare estimate runs
/// as soon as the trip details are valid and again after each change.
class BookingForm extends StatefulWidget {
  const BookingForm(this.repo,
      {required this.corporate, this.existing, this.lookup, super.key});
  final TransportRepository repo;
  final bool corporate;
  final Json? existing;
  final PlaceLookup? lookup;
  @override
  State<BookingForm> createState() => _BookingFormState();
}

class _BookingFormState extends State<BookingForm> {
  late final lookup = widget.lookup ?? PlaceLookup(widget.repo);
  Json? preview;
  Object? previewError;
  bool previewing = false;
  int previewRevision = 0;
  late final Json original = widget.existing ?? {};
  late Json pickup = object(original['pickup']),
      dropoff = object(original['dropoff']);
  late int passengers = (original['passengers'] as num?)?.toInt() ?? 1;
  late final luggage = <String, int>{
    for (final size in ['large', 'medium', 'small'])
      size: (object(original['luggage'])[size] as num?)?.toInt() ?? 0,
  };
  late final notes = controller(original['specialRequest']);
  late final flight = controller(object(original['flight'])['number']);
  late String flightAt = wireLocal(object(original['flight'])['at']) ?? '';
  late final DateTime? originalPickup =
      DateTime.tryParse(text(original['pickupAt'], ''));
  late DateTime day =
      originalPickup == null ? malaysiaNow() : malaysiaNow(originalPickup);
  late int? minute = originalPickup == null ? null : day.hour * 60 + day.minute;
  late bool quotation = original['quotationRequired'] == true;
  late bool po = original['purchaseOrderRequired'] == true;
  bool get airport => preview?['airportRelated'] == true;
  String? category;
  Json estimate = {};
  bool estimating = false;
  int estimateRevision = 0;
  Timer? estimateTimer;
  Object? estimateError;
  Json? savedBooking;
  int step = 0;
  bool pickupActive = true;
  bool busy = false;
  bool confirming = false;
  bool refreshRequired = false;
  Object? error;

  TextEditingController controller(Object? value) =>
      TextEditingController(text: text(value, ''));
  String? wireLocal(Object? input) {
    final parsed = DateTime.tryParse(text(input, ''));
    if (parsed == null) return null;
    final local = malaysiaNow(parsed);
    return mytSlot(local, local.hour * 60 + local.minute);
  }

  @override
  void initState() {
    super.initState();
    if (widget.existing != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) previewRoute();
      });
    }
  }

  @override
  void dispose() {
    estimateTimer?.cancel();
    notes.dispose();
    flight.dispose();
    super.dispose();
  }

  Json booking({bool includeCategory = true}) => {
        'pickup': pickup,
        'dropoff': dropoff,
        'pickupAt': mytSlot(day, minute!),
        'passengers': passengers,
        'luggage': {
          for (final size in ['small', 'medium', 'large']) size: luggage[size]
        },
        if (notes.text.trim().isNotEmpty) 'specialRequest': notes.text.trim(),
        if (airport && flight.text.trim().isNotEmpty)
          'flight': {'number': flight.text.trim(), 'at': flightAt},
        'quotationRequired': quotation,
        'purchaseOrderRequired': widget.corporate && po,
        if (includeCategory && category != null) 'categoryId': category,
      };

  bool get routeReady =>
      validBookingLocation(pickup) && validBookingLocation(dropoff);

  bool get flightValid =>
      !airport ||
      flight.text.trim().isEmpty && flightAt.isEmpty ||
      flight.text.trim().isNotEmpty &&
          RegExp(r'^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$').hasMatch(flightAt) &&
          DateTime.tryParse(flightAt) != null;

  bool get validDetails =>
      routeReady &&
      minute != null &&
      pickupSlots(day, malaysiaNow()).contains(minute) &&
      passengers > 0 &&
      luggage.values.every((count) => count >= 0) &&
      flightValid;

  Json get selected => records(estimate['categories']).firstWhere(
      (item) => item['id'] == category,
      orElse: () => <String, dynamic>{});

  /// Applies a trip-detail change and refreshes the estimate for it.
  void change(VoidCallback update) {
    setState(update);
    scheduleEstimate();
  }

  void scheduleEstimate() {
    estimateTimer?.cancel();
    // A reply for older details must not replace the newer estimate.
    estimateRevision++;
    setState(() {
      estimate = {};
      estimateError = null;
      estimating = false;
      refreshRequired = false;
    });
    if (!validDetails) return;
    estimateTimer = Timer(const Duration(milliseconds: 400), runEstimate);
  }

  Future<void> runEstimate() async {
    if (!validDetails) return;
    final revision = ++estimateRevision;
    setState(() {
      estimating = true;
      estimateError = null;
      // A refresh after a 409 starts from a clean state.
      error = null;
    });
    try {
      final result = await widget.repo.estimate(booking(includeCategory: false),
          id: widget.existing?['id'] as String?);
      if (!mounted || revision != estimateRevision) return;
      final previousCategory = category ?? object(original['category'])['id'];
      final options = records(result['categories']);
      setState(() {
        estimate = result;
        refreshRequired = false;
        category = options.any((item) => item['id'] == previousCategory)
            ? previousCategory as String
            : widget.existing == null
                ? result['recommendedCategoryId'] as String?
                : null;
      });
    } catch (failure) {
      if (mounted && revision == estimateRevision) {
        setState(() => estimateError = failure);
      }
    } finally {
      if (mounted && revision == estimateRevision) {
        setState(() => estimating = false);
      }
    }
  }

  Future<void> date() async {
    final now = malaysiaNow();
    final today = DateTime(now.year, now.month, now.day);
    final current = DateTime(day.year, day.month, day.day);
    final result = await showDatePicker(
        context: context,
        initialDate: current.isBefore(today) ? today : current,
        firstDate: today,
        lastDate: DateTime(now.year + 5));
    if (result != null && mounted) {
      change(() {
        day = result;
        minute = null;
      });
    }
  }

  Future<void> time() async {
    final slots = pickupSlots(day, malaysiaNow());
    final chosen = await showModalBottomSheet<int>(
        context: context,
        isScrollControlled: true,
        builder: (sheet) => _SheetFrame(
              title: 'Pickup time (MYT)',
              child: slots.isEmpty
                  ? const DdAlert(
                      'No remaining slots today. Choose another date.',
                      icon: DdIconData.clock,
                      kind: DdAlertKind.warn)
                  : Wrap(spacing: 8, runSpacing: 8, children: [
                      for (final value in slots)
                        DdChip(_clock(value),
                            selected: value == minute,
                            onTap: () => Navigator.pop(sheet, value)),
                    ]),
            ));
    if (chosen != null && mounted) change(() => minute = chosen);
  }

  Future<void> editLuggage() async {
    final draft = Map<String, int>.of(luggage);
    final done = await showModalBottomSheet<bool>(
        context: context,
        isScrollControlled: true,
        builder: (sheet) => StatefulBuilder(
            builder: (sheet, update) => _SheetFrame(
                  title: 'Luggage',
                  child: DdStack(gap: 12, [
                    for (final size in draft.keys)
                      DdStepper(
                          label: statusLabel(size),
                          value: draft[size]!,
                          min: 0,
                          noun: '$size bags',
                          onChanged: (value) =>
                              update(() => draft[size] = value)),
                    DdButton('Done',
                        onPressed: () => Navigator.pop(sheet, true)),
                  ]),
                )));
    if (done == true && mounted) change(() => luggage.addAll(draft));
  }

  Future<void> pick(bool first) async {
    setState(() => pickupActive = first);
    final result = await Navigator.push<Json>(
        context,
        MaterialPageRoute(
            builder: (_) => RoutePicker(
                first ? 'Pickup location' : 'Drop-off location',
                first ? pickup : dropoff,
                lookup: lookup)));
    if (result != null && mounted) {
      final previous = first ? pickup : dropoff;
      final coordinatesChanged = previous['latitude'] != result['latitude'] ||
          previous['longitude'] != result['longitude'];
      setState(() {
        if (coordinatesChanged) {
          flight.clear();
          flightAt = '';
        }
        if (first) {
          pickup = result;
        } else {
          dropoff = result;
        }
      });
      if (coordinatesChanged || preview == null) await previewRoute();
    }
  }

  void clear(bool first) {
    previewRevision++;
    setState(() {
      if (first) {
        pickup = {};
      } else {
        dropoff = {};
      }
      preview = null;
      previewError = null;
      previewing = false;
      flight.clear();
      flightAt = '';
    });
  }

  Future<void> previewRoute() async {
    if (!routeReady) return;
    final revision = ++previewRevision;
    setState(() {
      preview = null;
      previewError = null;
      previewing = true;
    });
    try {
      final result = await lookup.preview(pickup, dropoff);
      if (!hasValidRoadRoute(result)) {
        throw const ApiFailure(
            0, 'No valid road route was returned. Try again.');
      }
      if (mounted && revision == previewRevision) {
        setState(() {
          preview = result;
          if (!airport) {
            flight.clear();
            flightAt = '';
          }
        });
      }
    } catch (failure) {
      if (mounted && revision == previewRevision) {
        setState(() => previewError = failure);
      }
    } finally {
      if (mounted && revision == previewRevision) {
        setState(() => previewing = false);
      }
    }
  }

  Future<void> pickFlightTime() async {
    final now = malaysiaNow();
    final previous = DateTime.tryParse(flightAt);
    final chosen = await showDatePicker(
      context: context,
      initialDate: previous ?? DateTime(day.year, day.month, day.day),
      firstDate: DateTime(now.year - 1),
      lastDate: DateTime(now.year + 6),
    );
    if (!mounted || chosen == null) return;
    var hour = previous?.hour ?? 0;
    var minuteOfHour = previous?.minute ?? 0;
    final time = await showModalBottomSheet<int>(
      context: context,
      builder: (sheet) => StatefulBuilder(
          builder: (sheet, update) => _SheetFrame(
                title: 'Flight time (MYT)',
                child: DdStack(gap: 12, [
                  Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                    DropdownButton<int>(
                      value: hour,
                      onChanged: (value) => update(() => hour = value!),
                      items: [
                        for (var i = 0; i < 24; i++)
                          DropdownMenuItem(value: i, child: Text(two(i)))
                      ],
                    ),
                    const Text(' : '),
                    DropdownButton<int>(
                      value: minuteOfHour,
                      onChanged: (value) => update(() => minuteOfHour = value!),
                      items: [
                        for (var i = 0; i < 60; i++)
                          DropdownMenuItem(value: i, child: Text(two(i)))
                      ],
                    ),
                  ]),
                  DdButton('Use flight time',
                      onPressed: () =>
                          Navigator.pop(sheet, hour * 60 + minuteOfHour)),
                ]),
              )),
    );
    if (mounted && airport && time != null) {
      change(() => flightAt = mytSlot(chosen, time));
    }
  }

  Future<void> action(Future<void> Function() work) async {
    if (busy) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await work();
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> submit() async {
    if (busy || confirming || refreshRequired || estimating) return;
    if (!validDetails || selected.isEmpty) {
      notify(context, 'The selected time or category is no longer available.');
      return;
    }
    final quotedFare = selected['estimatedFare'];
    final changed = widget.existing != null &&
        (category != object(original['category'])['id'] ||
            quotedFare != original['estimatedFare']);
    confirming = true;
    final bool accepted;
    try {
      accepted = await confirm(
          context,
          changed ? 'Accept changed booking' : 'Confirm booking',
          'Use ${selected['name']} at ${money(quotedFare)}?',
          action: changed ? 'Accept and save' : 'Confirm');
    } finally {
      confirming = false;
    }
    if (!accepted || !mounted) return;
    await action(() async {
      final id = widget.existing?['id'];
      final Json result;
      try {
        result = id == null
            ? await widget.repo.send('POST', '/bookings', {
                ...booking(),
                'acceptedFare': quotedFare,
              })
            : await widget.repo.send('PUT', '/bookings/$id', {
                'booking': booking(),
                'acceptance': {
                  'categoryId': category,
                  'estimatedFare': quotedFare
                },
              });
      } on ApiFailure catch (failure) {
        if (mounted && failure.status == 409) {
          setState(() => refreshRequired = true);
        }
        rethrow;
      }
      if (!mounted) return;
      setState(() {
        savedBooking = result;
        step = 2;
      });
    });
  }

  void toDetails() {
    if (previewing || !routeReady || !hasValidRoadRoute(preview)) return;
    setState(() {
      step = 1;
      error = null;
    });
    scheduleEstimate();
  }

  @override
  Widget build(BuildContext context) => PopScope(
        // Back from Trip details returns to the route step, not out of the flow.
        canPop: step != 1 && !busy,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop && step == 1 && !busy) setState(() => step = 0);
        },
        child: switch (step) {
          0 => _route(context),
          1 => _details(context),
          _ => _confirmation(context, savedBooking!),
        },
      );

  // Step 1 · Route ----------------------------------------------------------

  Widget _route(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    final distance = (preview?['distanceKm'] as num?)?.toStringAsFixed(2);
    return Scaffold(
      // The sheet's rounded corners sit over map ground, as on the board.
      backgroundColor: AppColors.mapGround,
      body: LayoutBuilder(
          builder: (context, box) => Column(children: [
                Expanded(
                  child: Stack(children: [
                    Positioned.fill(
                        child: BookingLocationsMap(
                            pickup: pickup,
                            dropoff: dropoff,
                            route: preview,
                            padding:
                                EdgeInsets.fromLTRB(40, top + 90, 40, 40))),
                    Positioned(
                      top: top + 16,
                      left: 16,
                      right: 16,
                      child: Row(children: [
                        DdIconButton(DdIconData.back,
                            label: 'Back',
                            color: AppColors.primary,
                            onPressed: () => Navigator.maybePop(context),
                            decoration: _floating(10)),
                        const SizedBox(width: 10),
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 6),
                          decoration: BoxDecoration(
                              color: AppColors.surface,
                              borderRadius: BorderRadius.circular(99),
                              border: Border.all(color: AppColors.border)),
                          child: Text(
                              widget.existing == null
                                  ? 'Step 1 of 3 · Route'
                                  : 'Edit booking · Route',
                              style: const TextStyle(
                                  fontSize: 12.5,
                                  height: 1.5,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.primary)),
                        ),
                      ]),
                    ),
                  ]),
                ),
                ConstrainedBox(
                    constraints: BoxConstraints(maxHeight: box.maxHeight * .7),
                    child: SingleChildScrollView(
                        child: _Sheet(children: [
                      Stack(children: [
                        Column(children: [
                          _LocationInput(
                              label: 'Pickup',
                              place: pickup,
                              end: false,
                              focused: pickupActive,
                              onTap: () => pick(true),
                              onClear: busy ? null : () => clear(true)),
                          const SizedBox(height: 8),
                          _LocationInput(
                              label: 'Drop-off',
                              place: dropoff,
                              end: true,
                              focused: !pickupActive,
                              onTap: () => pick(false),
                              onClear: busy ? null : () => clear(false)),
                        ]),
                      ]),
                      if (previewing)
                        const LinearProgressIndicator(
                            minHeight: 3,
                            semanticsLabel: 'Calculating road distance')
                      else if (distance != null)
                        Padding(
                          padding: const EdgeInsets.fromLTRB(2, 2, 2, 0),
                          child: Row(children: [
                            Expanded(
                                child: Text('Road distance (estimated)',
                                    style: AppText.sm
                                        .copyWith(color: AppColors.muted))),
                            Text('$distance km',
                                style: AppText.bold
                                    .copyWith(fontFeatures: AppText.num)),
                          ]),
                        ),
                      if (previewError != null)
                        DdAlert(previewError.toString(),
                            kind: DdAlertKind.bad,
                            icon: DdIconData.info,
                            action: DdLink('Retry',
                                onPressed: previewing || !routeReady
                                    ? null
                                    : previewRoute,
                                style: const TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.errorText))),
                      if (airport)
                        const DdAlert(
                            'Airport transfer detected. You can add your flight number next.',
                            icon: DdIconData.plane),
                      DdButton('Continue',
                          onPressed: previewing ||
                                  !routeReady ||
                                  !hasValidRoadRoute(preview)
                              ? null
                              : toDetails),
                    ]))),
              ])),
    );
  }

  // Step 2 · Trip details ---------------------------------------------------

  Widget _details(BuildContext context) {
    final options = records(estimate['categories']);
    final distance =
        (estimate['distanceKm'] as num? ?? preview?['distanceKm'] as num?)
            ?.toStringAsFixed(2);
    final ready = validDetails &&
        selected.isNotEmpty &&
        !estimating &&
        !busy &&
        estimateError == null;
    return Scaffold(
      appBar: DdHeader('Trip details',
          compact: true,
          subtitle:
              '${widget.existing == null ? 'Step 2 of 3' : 'Edit booking'}'
              ' · ${placeName(pickup['address'])} to '
              '${placeName(dropoff['address'])}',
          onBack: busy ? null : () => setState(() => step = 0)),
      body: DdBody(gap: 16, [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
              child: DdInputButton(
                  label: 'Date',
                  value: longDate(DateTime.utc(day.year, day.month, day.day)
                      .subtract(const Duration(hours: 8))),
                  icon: DdIconData.calendar,
                  onTap: busy ? null : date)),
          const SizedBox(width: 10),
          SizedBox(
              width: 130,
              child: DdInputButton(
                  label: 'Pickup time',
                  value: minute == null ? 'Select' : _clock(minute!),
                  placeholder: minute == null,
                  icon: DdIconData.clock,
                  onTap: busy ? null : time)),
        ]),
        if (minute != null && !pickupSlots(day, malaysiaNow()).contains(minute))
          const DdAlert('This pickup time has passed. Choose another time.',
              icon: DdIconData.clock, kind: DdAlertKind.warn),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(
              width: 130,
              child: DdStepper(
                  label: 'Passengers',
                  value: passengers,
                  onChanged: busy
                      ? null
                      : (value) => change(() => passengers = value))),
          if (airport) ...[
            const SizedBox(width: 10),
            Expanded(
                child: DdTextField(
                    label: 'Flight number',
                    optional: true,
                    controller: flight,
                    icon: DdIconData.plane,
                    hint: 'e.g. MH 002',
                    enabled: !busy,
                    onChanged: (_) => scheduleEstimate())),
          ],
        ]),
        if (airport && flight.text.trim().isNotEmpty)
          DdInputButton(
              label: 'Flight date and time',
              value: flightAt.isEmpty
                  ? 'Choose flight date and time (MYT)'
                  : '${longDate(DateTime.parse('${flightAt}Z').subtract(const Duration(hours: 8)))}'
                      ' · ${flightAt.substring(11, 16)}',
              placeholder: flightAt.isEmpty,
              icon: DdIconData.calendar,
              onTap: busy ? null : pickFlightTime),
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const DdLabel('Luggage'),
          const SizedBox(height: 6),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final entry in luggage.entries)
              DdChip('${entry.value} ${entry.key}',
                  selected: entry.value > 0, onTap: busy ? null : editLuggage),
          ]),
        ]),
        DdStack(gap: 8, [
          const DdSectionLabel('Choose a vehicle'),
          if (!validDetails)
            DdEmpty(minute == null
                ? 'Choose a pickup time to see vehicles and fares.'
                : 'Complete the trip details to see vehicles and fares.')
          else if (estimating ||
              (options.isEmpty && estimateError == null && estimate.isEmpty))
            const DdLoading()
          else if (estimateError != null)
            DdErrorBanner(estimateError!, onRetry: runEstimate)
          else if (options.isEmpty)
            const DdAlert(
                'No suitable vehicles with configured pricing are available for this slot.',
                icon: DdIconData.info,
                kind: DdAlertKind.warn)
          else
            for (final item in options)
              DdVehicleCard(
                  name: text(item['name']),
                  detail: item['maxPassengers'] is num
                      ? 'Up to ${item['maxPassengers']} passengers'
                      : '',
                  price: money(item['estimatedFare']),
                  icon: _vehicleIcon(item['name']),
                  recommended: item['id'] == estimate['recommendedCategoryId'],
                  selected: item['id'] == category,
                  onTap: busy
                      ? null
                      : () => setState(() => category = item['id'] as String)),
        ]),
        // Booking options that the handoff board does not show.
        DdStack(gap: 8, [
          const DdSectionLabel('More options'),
          DdTextField(
              label: 'Special requests',
              optional: true,
              controller: notes,
              hint: 'e.g. child seat, meet at arrival hall',
              enabled: !busy,
              maxLines: 3,
              minHeight: 84),
          _Toggle(
              title: 'Request quotation',
              subtitle: 'Ask for a quotation before assignment.',
              value: quotation,
              onChanged:
                  busy ? null : (value) => setState(() => quotation = value)),
          if (widget.corporate)
            _Toggle(
                title: 'Require purchase order',
                value: po,
                onChanged: busy ? null : (value) => setState(() => po = value)),
        ]),
      ]),
      bottomNavigationBar: _FareBar(
        distance: distance,
        fare: selected.isEmpty ? null : money(selected['estimatedFare']),
        error: error,
        child: refreshRequired
            ? DdButton('Refresh estimate',
                busy: estimating,
                onPressed: busy || estimating ? null : runEstimate)
            : DdButton(
                busy
                    ? 'Submitting…'
                    : widget.existing == null
                        ? 'Submit booking request'
                        : 'Save changes',
                busy: busy,
                onPressed: ready ? submit : null),
      ),
    );
  }

  // Step 3 · Server confirmation -------------------------------------------

  Widget _confirmation(BuildContext context, Json saved) => Scaffold(
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: DdStack(
                  gap: 16,
                  crossAxisAlignment: CrossAxisAlignment.center,
                  [
                    Container(
                      width: 64,
                      height: 64,
                      alignment: Alignment.center,
                      decoration: const BoxDecoration(
                          color: AppColors.success, shape: BoxShape.circle),
                      child: const DdIcon(DdIconData.check,
                          size: 30, stroke: 2.2, color: AppColors.successText),
                    ),
                    Semantics(
                      header: true,
                      child: Text(
                          widget.existing == null
                              ? 'Booking request submitted'
                              : 'Booking updated',
                          textAlign: TextAlign.center,
                          style: AppText.title),
                    ),
                    Text('You will get a notification when the status changes.',
                        textAlign: TextAlign.center,
                        style: AppText.body.copyWith(color: AppColors.muted)),
                    DdCard(
                        child: DdStack(gap: 8, [
                      DdKeyValue('Reference', bookingReferenceOf(saved),
                          boldValue: true),
                      Row(children: [
                        Expanded(
                            child: Text('Status',
                                style: AppText.sm
                                    .copyWith(color: AppColors.muted))),
                        DdBadge(statusLabel(saved['status']),
                            tone: statusTone(saved['status'])),
                      ]),
                      DdKeyValue('Pickup', shortWhen(saved['pickupAt'])),
                      if (saved['estimatedFare'] != null)
                        DdKeyValue(
                            'Estimated fare', money(saved['estimatedFare']),
                            boldValue: true),
                    ])),
                    DdButton('View booking', onPressed: () async {
                      await Navigator.push<void>(
                          context,
                          MaterialPageRoute(
                              builder: (_) => BookingDetail(
                                  widget.repo, saved['id'] as String,
                                  corporate: widget.corporate)));
                      if (context.mounted) Navigator.pop(context, true);
                    }),
                    DdButton(
                        widget.existing == null
                            ? 'Back to Home'
                            : 'Back to booking',
                        kind: DdButtonKind.secondary,
                        onPressed: () => Navigator.pop(context, true)),
                  ]),
            ),
          ),
        ),
      );
}

String _clock(int minutes) => '${two(minutes ~/ 60)}:${two(minutes % 60)}';

DdIconData _vehicleIcon(Object? name) {
  final value = text(name, '').toLowerCase();
  if (value.contains('van') || value.contains('seater')) return DdIconData.van;
  if (value.contains('mpv') || value.contains('suv')) return DdIconData.mpv;
  return DdIconData.sedan;
}

BoxDecoration _floating(double radius) => BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(radius),
        border: Border.all(color: AppColors.border),
        boxShadow: const [
          BoxShadow(
              color: Color(0x26002b41), offset: Offset(0, 1), blurRadius: 3)
        ]);

/// `.sheet` with its `.grab` handle, under the map.
class _Sheet extends StatelessWidget {
  const _Sheet({required this.children});
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Container(
        decoration: const BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.vertical(top: Radius.circular(18)),
            boxShadow: [
              BoxShadow(
                  color: Color(0x1f002b41),
                  offset: Offset(0, -6),
                  blurRadius: 20)
            ]),
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 10, 20, 22),
            child: DdStack(gap: 12, [
              Center(
                child: Container(
                    width: 36,
                    height: 4,
                    decoration: BoxDecoration(
                        color: AppColors.border,
                        borderRadius: BorderRadius.circular(4))),
              ),
              ...children,
            ]),
          ),
        ),
      );
}

/// A location row in the route sheet: pin, place name and a clear button.
class _LocationInput extends StatelessWidget {
  const _LocationInput(
      {required this.label,
      required this.place,
      required this.end,
      required this.focused,
      required this.onTap,
      required this.onClear});
  final String label;
  final Json place;
  final bool end;
  final bool focused;
  final VoidCallback onTap;
  final VoidCallback? onClear;

  @override
  Widget build(BuildContext context) {
    final chosen = validBookingLocation(place);
    final radius = BorderRadius.circular(AppRadius.control);
    return Semantics(
      button: true,
      label: chosen ? '$label, ${place['address']}' : 'Choose $label location',
      child: Container(
        decoration: BoxDecoration(
            borderRadius: radius,
            boxShadow: focused
                ? const [BoxShadow(color: Color(0x2e006b91), spreadRadius: 3)]
                : null),
        child: Material(
          color: AppColors.surface,
          shape: RoundedRectangleBorder(
              borderRadius: radius,
              side: BorderSide(
                  color: focused ? AppColors.accent : AppColors.border)),
          child: InkWell(
            borderRadius: radius,
            onTap: onTap,
            child: Container(
              constraints: const BoxConstraints(minHeight: 52),
              padding: const EdgeInsets.only(left: 14, right: 4),
              child: Row(children: [
                DdPin(end: end),
                const SizedBox(width: 10),
                Expanded(
                    child: ExcludeSemantics(
                  child: Text(chosen ? placeName(place['address']) : label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: chosen
                          ? AppText.bold.copyWith(fontSize: 16)
                          : const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w500,
                              color: AppColors.muted)),
                )),
                if (chosen)
                  DdIconButton(DdIconData.close,
                      label: 'Clear ${label.toLowerCase()}',
                      size: 20,
                      color: AppColors.muted,
                      onPressed: onClear)
                else
                  const SizedBox(width: 44, height: 44),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

/// Fixed fare summary and submit button under the trip details.
class _FareBar extends StatelessWidget {
  const _FareBar(
      {required this.distance,
      required this.fare,
      required this.error,
      required this.child});
  final String? distance;
  final String? fare;
  final Object? error;
  final Widget child;
  @override
  Widget build(BuildContext context) => Container(
        decoration: const BoxDecoration(
            color: AppColors.surface,
            border: Border(top: BorderSide(color: AppColors.border))),
        child: SafeArea(
          top: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
            child: DdStack(gap: 10, [
              if (error != null)
                DdAlert(error.toString(),
                    icon: DdIconData.info, kind: DdAlertKind.bad),
              Row(children: [
                Expanded(
                  child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                            distance == null
                                ? 'Estimated base fare'
                                : 'Estimated base fare · $distance km',
                            style: AppText.xs.copyWith(color: AppColors.muted)),
                        Text(
                            'Toll, parking and extra hours are added after the trip.',
                            style: AppText.xs.copyWith(color: AppColors.muted)),
                      ]),
                ),
                const SizedBox(width: 12),
                Text(fare ?? '—',
                    style: AppText.big.copyWith(fontFeatures: AppText.num)),
              ]),
              child,
            ]),
          ),
        ),
      );
}

/// A settings-style switch row in a card.
class _Toggle extends StatelessWidget {
  const _Toggle(
      {required this.title,
      this.subtitle,
      required this.value,
      required this.onChanged});
  final String title;
  final String? subtitle;
  final bool value;
  final ValueChanged<bool>? onChanged;
  @override
  Widget build(BuildContext context) => DdCard(
        flat: true,
        padding: const EdgeInsets.fromLTRB(16, 10, 10, 10),
        child: MergeSemantics(
          child: Row(children: [
            Expanded(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: AppText.bold.copyWith(fontSize: 15)),
                    if (subtitle != null)
                      Text(subtitle!,
                          style: AppText.xs.copyWith(color: AppColors.muted)),
                  ]),
            ),
            Switch(
                value: value,
                onChanged: onChanged,
                activeTrackColor: AppColors.primary),
          ]),
        ),
      );
}

/// A bottom sheet with a title, used for time, luggage and flight time.
class _SheetFrame extends StatelessWidget {
  const _SheetFrame({required this.title, required this.child});
  final String title;
  final Widget child;
  @override
  Widget build(BuildContext context) => SafeArea(
        child: ConstrainedBox(
          constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(context).height * 0.8),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
            child: DdStack(gap: 14, [
              Semantics(
                  header: true,
                  child: Text(title,
                      style: AppText.header.copyWith(fontSize: 17))),
              child,
            ]),
          ),
        ),
      );
}
