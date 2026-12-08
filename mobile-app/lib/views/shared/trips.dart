import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../models/api_models.dart';
import '../../models/private_image.dart';
import '../../repositories/transport_repository.dart';
import '../../services/private_image_picker.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/dd.dart';
import '../customer/documents.dart';

/// Trip status badge. The milestones between Assigned and Completed read
/// "In Progress", as on the boards.
DdBadge tripBadge(Object? status) {
  final working =
      status != null && status != 'ASSIGNED' && status != 'COMPLETED';
  return DdBadge(working ? 'In Progress' : statusLabel(status),
      tone: statusTone(working ? 'IN_PROGRESS' : status));
}

/// "Driver Active trip" board for drivers (route and details, milestones
/// and the one allowed next action), and the read-only trip for customers.
class TripDetail extends StatefulWidget {
  const TripDetail(this.repo, this.id,
      {required this.driver,
      this.corporate = false,
      this.historical = false,
      this.imagePicker = const PrivateImagePicker(),
      super.key});
  final TransportRepository repo;
  final String id;
  final bool driver;
  final bool corporate;
  final bool historical;
  final PrivateImagePicker imagePicker;
  @override
  State<TripDetail> createState() => _TripDetailState();
}

class _TripDetailState extends State<TripDetail> with WidgetsBindingObserver {
  bool busy = false;
  Json? loaded;
  VoidCallback? reloadTrip;
  bool get canOperate => widget.driver && !widget.historical;
  String get route => '/trips/${widget.id}';

  @override
  void initState() {
    super.initState();
    if (widget.driver) WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    if (widget.driver) WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && !busy) reloadTrip?.call();
  }

  void show(Json? trip) => WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) setState(() => loaded = trip);
      });

  Future<Json> load() async {
    try {
      final trip = await widget.repo.get(route);
      show(trip);
      return trip;
    } on ApiFailure catch (error) {
      show(null);
      if (widget.driver && (error.status == 403 || error.status == 404)) {
        throw ApiFailure(
            error.status, 'This trip is no longer available to your account.');
      }
      rethrow;
    }
  }

  Future<void> work(Future<void> Function() action) async {
    if (busy) return;
    setState(() => busy = true);
    try {
      await action();
    } catch (e) {
      if (mounted) notify(context, e);
      if (e is ApiFailure && [403, 404, 409].contains(e.status) && mounted) {
        reloadTrip?.call();
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  /// Records the only allowed next milestone after confirmation. The modal
  /// dialog blocks a second tap; [busy] covers the request.
  Future<void> advance(String next) async {
    if (busy) return;
    final accepted = await confirm(context, '${tripActionLabel(next)}?',
        'The server will record the milestone time and update trip progress.',
        action: 'Confirm');
    if (!mounted || !accepted) return;
    await work(() async {
      await widget.repo.advanceTrip(widget.id, next);
      if (mounted) reloadTrip?.call();
    });
  }

  Future<void> addProof(Json trip) async {
    await Navigator.push<bool>(
        context,
        MaterialPageRoute(
            builder: (_) => ProofOfService(widget.repo, trip,
                imagePicker: widget.imagePicker)));
    if (mounted) reloadTrip?.call();
  }

  Future<void> viewProof() => work(() async {
        final image = await widget.repo.file('$route/proof');
        if (mounted) {
          await showDialog<void>(
              context: context,
              builder: (_) =>
                  Dialog(child: InteractiveViewer(child: Image.memory(image))));
        }
      });

  Future<void> navigate(String destination) async {
    final uri = Uri.https('www.google.com', '/maps/dir/',
        {'api': '1', 'destination': destination});
    try {
      if (!await launchUrl(uri, mode: LaunchMode.externalApplication) &&
          mounted) {
        notify(context, 'No map application is available.');
      }
    } catch (_) {
      if (mounted) notify(context, 'No map application is available.');
    }
  }

  String when(Object? stamp) =>
      isMytToday(stamp) ? clockTime(stamp) : shortWhen(stamp);

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: DdHeader(text(loaded?['bookingReference'], 'Trip details'),
          compact: true,
          trailing: loaded == null ? null : tripBadge(loaded!['status'])),
      body: RemoteView<Json>(
          load: load,
          loading: const DdLoading(),
          error: (error, retry) =>
              DdBody([DdErrorBanner(error, onRetry: retry)]),
          builder: (context, trip, reload) {
            reloadTrip = reload;
            final status = text(trip['status']);
            final next = canOperate ? nextTripStatus(status) : null;
            final proof = trip['proofAvailable'] == true;
            final customer = object(trip['customer']);
            final flight = object(trip['flight']);
            final pickup = text(trip['pickupAddress'], '');
            final dropoff = text(trip['dropoffAddress'], '');
            final luggage = luggageItems(trip['luggage']);
            final vehicle = vehicleLine(trip['vehicle']);
            final heading = const [
              'PICKED_UP',
              'ARRIVED_DESTINATION',
              'COMPLETED'
            ].contains(status)
                ? dropoff
                : pickup;
            final body = RefreshIndicator(
              onRefresh: () async => reload(),
              child: DdBody(gap: 12, [
                DdCard(
                    child: DdStack(gap: 10, [
                  DdRoute(
                      pickup: placeName(pickup),
                      pickupDetail: placeDetail(pickup),
                      dropoff: placeName(dropoff),
                      dropoffDetail: placeDetail(dropoff)),
                  const DdRule(),
                  if (widget.driver && customer['name'] != null)
                    DdKeyValue('Customer', text(customer['name'])),
                  if (widget.driver && customer['phone'] != null)
                    DdKeyValue('Phone', text(customer['phone'])),
                  if (!widget.driver && trip['driverName'] != null)
                    DdKeyValue('Driver', text(trip['driverName'])),
                  if (!widget.driver && vehicle != null)
                    DdKeyValue('Vehicle', vehicle),
                  DdKeyValue('Pickup', when(trip['pickupAt'])),
                  if (trip['passengers'] != null)
                    DdKeyValue('Passengers · Luggage',
                        '${trip['passengers']} · ${luggage.isEmpty ? 'None' : luggage.join(', ')}'),
                  if (widget.driver && flight['number'] != null)
                    DdKeyValue(
                        'Flight',
                        flight['at'] == null
                            ? text(flight['number'])
                            : '${flight['number']} · ${when(flight['at'])}'),
                  if (trip['specialRequest'] != null)
                    DdKeyValue(
                        'Special requests', text(trip['specialRequest'])),
                ])),
                DdCard(
                    child: DdStack(gap: 12, [
                  const DdSectionLabel('Milestones'),
                  DdTimeline(tripSteps(trip, nextIsNow: widget.driver)),
                ])),
                if (!widget.driver &&
                    (trip['estimatedFare'] != null ||
                        trip['finalFare'] != null))
                  DdCard(
                      child: DdStack(gap: 10, [
                    if (trip['estimatedFare'] != null)
                      DdKeyValue(
                          'Estimated fare', money(trip['estimatedFare'])),
                    if (trip['finalFare'] != null)
                      DdKeyValue('Final fare', money(trip['finalFare'])),
                  ])),
                if ((widget.driver && proof) || !widget.driver)
                  DdCard(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      child: Column(children: [
                        if (widget.driver && proof)
                          DdListRow(
                              icon: DdIconData.image,
                              label: 'View uploaded proof',
                              onTap: busy ? null : viewProof),
                        if (!widget.driver)
                          DdListRow(
                              icon: DdIconData.file,
                              label: 'Business documents',
                              onTap: () => Navigator.push<void>(
                                  context,
                                  MaterialPageRoute(
                                      builder: (_) => Documents(widget.repo,
                                          bookingId:
                                              trip['bookingId'] as String,
                                          reference: trip['bookingReference']
                                              as String?,
                                          corporate: widget.corporate)))),
                      ])),
              ]),
            );
            if (next == null) return body;
            // Completing needs the proof photo first (Proof of service).
            final needsProof = next == 'COMPLETED' && !proof;
            return Column(children: [
              Expanded(child: body),
              DdActionBar([
                DdButton(
                    needsProof ? 'Add proof of service' : tripActionLabel(next),
                    large: true,
                    busy: busy,
                    onPressed: busy
                        ? null
                        : needsProof
                            ? () => addProof(trip)
                            : () => advance(next)),
                DdButton('Open directions',
                    kind: DdButtonKind.secondary,
                    small: true,
                    onPressed: () => navigate(heading)),
              ]),
            ]);
          }));
}

/// "Driver Proof of service" board: one photo from the camera or gallery,
/// uploaded with progress, then the trip is completed.
class ProofOfService extends StatefulWidget {
  const ProofOfService(this.repo, this.trip,
      {this.imagePicker = const PrivateImagePicker(), super.key});
  final TransportRepository repo;
  final Json trip;
  final PrivateImagePicker imagePicker;
  @override
  State<ProofOfService> createState() => _ProofOfServiceState();
}

class _ProofOfServiceState extends State<ProofOfService> {
  PrivateImage? image;
  bool busy = false;
  double? progress;
  Object? failure;
  late bool onFile = widget.trip['proofAvailable'] == true;
  String get id => widget.trip['id'] as String;

  Future<void> pick(ImageSource source) async {
    if (busy) return;
    setState(() => busy = true);
    try {
      final selected = await widget.imagePicker.pick(source);
      // A cancelled picker returns null and keeps the current photo.
      if (mounted && selected != null) {
        setState(() {
          image = selected;
          failure = null;
        });
      }
    } catch (error) {
      if (mounted) notify(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  /// Uploads the photo (unless one is already on file), then records the
  /// Completed milestone. A failed upload keeps the photo for a retry.
  Future<void> submit() async {
    if (busy) return;
    final accepted = await confirm(
        context,
        'Complete Trip?',
        onFile
            ? 'The server will record the completion time.'
            : 'The photo will be uploaded as proof of service, then the '
                'trip is marked as completed.',
        action: 'Confirm');
    if (!mounted || !accepted || busy) return;
    setState(() {
      busy = true;
      failure = null;
    });
    try {
      if (!onFile) {
        try {
          await widget.repo.uploadTripProof(id, image!, onProgress: (value) {
            if (mounted) setState(() => progress = value);
          });
        } catch (error) {
          if (mounted) setState(() => failure = error);
          if (error is ApiFailure &&
              [403, 404, 409].contains(error.status) &&
              mounted) {
            // The trip changed; Trip details reloads its current state.
            Navigator.pop(context, false);
          }
          return;
        }
        if (!mounted) return;
        setState(() => onFile = true);
      }
      await widget.repo.advanceTrip(id, 'COMPLETED');
      if (mounted) {
        notify(context, 'Trip completed.');
        Navigator.pop(context, true);
      }
    } catch (error) {
      if (mounted) notify(context, error);
      if (error is ApiFailure && [403, 404].contains(error.status) && mounted) {
        Navigator.pop(context, false);
      }
    } finally {
      if (mounted) {
        setState(() {
          busy = false;
          progress = null;
        });
      }
    }
  }

  String get photoState => onFile
      ? 'Uploaded'
      : progress != null
          ? 'Uploading ${(progress! * 100).round()}%'
          : failure != null
              ? 'Upload failed'
              : 'Ready to upload';

  @override
  Widget build(BuildContext context) {
    final camera = !kIsWeb;
    final chosen = image;
    return PopScope(
      canPop: !busy,
      child: Scaffold(
        appBar: DdHeader('Proof of service',
            compact: true,
            subtitle: '${text(widget.trip['bookingReference'])} · '
                '${tripStepLabel(widget.trip['status'])}'),
        body: Column(children: [
          Expanded(
            child: DdBody(gap: 14, [
              Text(
                  'Add a photo as proof of service. You must upload it '
                  'before you can complete the trip.',
                  style: AppText.body.copyWith(color: AppColors.muted)),
              if (onFile && chosen == null)
                const DdAlert(
                    'A proof photo is already on file. You can complete the trip.',
                    icon: DdIconData.check)
              else if (!onFile) ...[
                DdDropArea(
                    title: camera ? 'Take a photo' : 'Choose a photo',
                    subtitle: camera ? 'or choose from gallery' : 'JPEG or PNG',
                    semanticLabel: camera ? 'Take a photo' : 'Choose a photo',
                    onTap: busy
                        ? null
                        : () => pick(
                            camera ? ImageSource.camera : ImageSource.gallery)),
                if (camera)
                  Center(
                      child: DdLink('Choose from gallery',
                          onPressed:
                              busy ? null : () => pick(ImageSource.gallery))),
              ],
              if (chosen != null)
                DdCard(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  child: Row(children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(8),
                      child: SizedBox(
                        width: 52,
                        height: 52,
                        child: Stack(fit: StackFit.expand, children: [
                          // `.vimg`: shown until the photo is decoded.
                          const ColoredBox(
                              color: AppColors.softBlue,
                              child: Center(
                                  child: DdIcon(DdIconData.image,
                                      size: 26, color: AppColors.secondary))),
                          Image.memory(chosen.bytes,
                              fit: BoxFit.cover,
                              semanticLabel: 'Selected proof photo',
                              errorBuilder: (_, __, ___) =>
                                  const SizedBox.shrink()),
                        ]),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                        child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                          Text(
                              'Proof photo (${chosen.extension.toUpperCase()})',
                              style: AppText.bold.copyWith(fontSize: 14)),
                          Text(photoState,
                              style:
                                  AppText.xs.copyWith(color: AppColors.muted)),
                        ])),
                    if (!onFile)
                      DdIconButton(DdIconData.close,
                          label: 'Remove photo',
                          color: AppColors.muted,
                          onPressed: busy
                              ? null
                              : () => setState(() {
                                    image = null;
                                    failure = null;
                                  })),
                  ]),
                ),
              if (progress != null)
                ClipRRect(
                    borderRadius: BorderRadius.circular(99),
                    child: LinearProgressIndicator(
                        value: progress,
                        minHeight: 6,
                        color: AppColors.accent,
                        backgroundColor: AppColors.softBlue)),
              if (failure != null)
                DdAlert(failure.toString(),
                    title: 'Upload failed',
                    icon: DdIconData.info,
                    kind: DdAlertKind.bad),
            ]),
          ),
          DdActionBar([
            DdButton(
                onFile
                    ? 'Complete Trip'
                    : failure != null
                        ? 'Retry upload'
                        : 'Upload proof and complete trip',
                large: true,
                busy: busy,
                onPressed: busy || (!onFile && chosen == null) ? null : submit),
          ]),
        ]),
      ),
    );
  }
}

/// Trip milestones as `.step` rows with MYT times. Customers see the
/// current status as "now"; drivers ([nextIsNow]) see their next action.
List<DdStep> tripSteps(Json trip, {bool nextIsNow = false}) {
  const order = [
    ('ASSIGNED', null),
    ('ON_THE_WAY', 'onTheWayAt'),
    ('ARRIVED_PICKUP', 'arrivedPickupAt'),
    ('PICKED_UP', 'pickedUpAt'),
    ('ARRIVED_DESTINATION', 'arrivedDestinationAt'),
    ('COMPLETED', 'completedAt'),
  ];
  final milestones = object(trip['milestones']);
  final current = order.indexWhere((step) => step.$1 == trip['status']);
  final now = nextIsNow ? current + 1 : current;
  return [
    for (var i = 0; i < order.length; i++)
      DdStep(
          tripStepLabel(order[i].$1),
          i < now || trip['status'] == 'COMPLETED'
              ? DdStepState.done
              : i == now
                  ? DdStepState.now
                  : DdStepState.todo,
          time: order[i].$2 == null || milestones[order[i].$2] == null
              ? null
              : clockTime(milestones[order[i].$2])),
  ];
}
