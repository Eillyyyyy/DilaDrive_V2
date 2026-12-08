import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../../controllers/session_controller.dart';
import '../../models/api_models.dart';
import '../../models/private_image.dart';
import '../../services/private_image_picker.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/dd.dart';
import '../shared/profile.dart';

/// `Sat, 30 Jun 2028` for a calendar date such as a licence expiry. The
/// value has no time zone, so it is formatted as is.
String _calendarDate(Object? value) {
  final date = DateTime.tryParse(text(value, ''));
  return date == null ? text(value) : dayHeading(date);
}

/// "Driver Profile" board: identity, account, the vehicle of the current
/// or next trip, the driving licence and its documents, and Sign out.
class DriverProfile extends StatelessWidget {
  const DriverProfile(this.session, {super.key});
  final SessionController session;

  void openDocument(
          BuildContext context, String id, String type, String label) =>
      Navigator.push<void>(
          context,
          MaterialPageRoute(
            builder: (_) => Scaffold(
                appBar: DdHeader(label, compact: true),
                body: RemoteView<Uint8List>(
                  load: () =>
                      session.repository.file('/accounts/$id/documents/$type'),
                  loading: const DdLoading(),
                  error: (error, retry) =>
                      DdBody([DdErrorBanner(error, onRetry: retry)]),
                  builder: (_, bytes, reload) => Center(
                      child: InteractiveViewer(
                    child: Image.memory(bytes,
                        fit: BoxFit.contain,
                        errorBuilder: (_, __, ___) => const Text(
                            'This document could not be previewed.')),
                  )),
                )),
          ));

  @override
  Widget build(BuildContext context) {
    final account = object(session.profile['account']);
    final driver = object(session.profile['driver']);
    final status = account['status'];
    return Column(children: [
      const DdHeader('Profile', onBack: null),
      Expanded(
        child: ProfileLayout(
          content: [
            ProfileIdentity(
                name: text(account['fullName']),
                role: 'Driver',
                // The board shows no badge for an active account.
                status: status == null || status == 'ACTIVE' ? null : status),
            DdCard(
                child: DdStack(gap: 12, [
              DdSectionLabel('Account',
                  trailing: DdLink('Edit',
                      onPressed: () => Navigator.push<void>(
                          context,
                          MaterialPageRoute(
                              builder: (_) => DriverAccountEdit(session))))),
              DdKeyValue('Email', text(account['email'])),
              DdKeyValue('Phone', text(account['phone'], 'Not provided')),
            ])),
            _VehicleCard(session),
            DdCard(
                child: DdStack(gap: 12, [
              const DdSectionLabel('Driving licence'),
              DdKeyValue('Licence number', text(driver['licenceNumber'])),
              DdKeyValue('Expiry', _calendarDate(driver['licenceExpiryDate'])),
              if (account['id'] case final String id) ...[
                const DdRule(),
                for (final (type, label) in [
                  ('LICENCE', 'View licence document'),
                  ('IC', 'View identity document')
                ])
                  DdListRow(
                      icon: DdIconData.image,
                      label: label,
                      padding: EdgeInsets.zero,
                      onTap: () => openDocument(context, id, type, label)),
              ],
            ])),
          ],
          footer: SignOutButton(session),
        ),
      ),
    ]);
  }
}

/// VEHICLE card. Vehicles are assigned per trip, so this shows the vehicle
/// of the driver's current or next open trip, and nothing when there is
/// none. Trips carry no vehicle category, so the board's Category row is
/// not shown.
class _VehicleCard extends StatelessWidget {
  const _VehicleCard(this.session);
  final SessionController session;
  @override
  Widget build(BuildContext context) => RemoteView<Json>(
      load: () async {
        final trips = await session.repository
            .page('/trips', {'scope': 'ACTIVE', 'size': '1'});
        return object(trips.items.firstOrNull?['vehicle']);
      },
      loading: const SizedBox.shrink(),
      error: (_, __) => const SizedBox.shrink(),
      builder: (context, vehicle, reload) {
        if (vehicle.isEmpty) return const SizedBox.shrink();
        final model =
            [vehicle['brand'], vehicle['model']].whereType<String>().join(' ');
        return DdCard(
            child: DdStack(gap: 12, [
          const DdSectionLabel('Vehicle'),
          if (model.isNotEmpty) DdKeyValue('Vehicle', model),
          DdKeyValue('Plate', text(vehicle['registrationNumber'])),
          Text('Assigned to your current or next trip.',
              style: AppText.xs.copyWith(color: AppColors.muted)),
        ]));
      });
}

/// Driver account edit, in the "Customer Edit profile" style: name and
/// phone, the locked email, and the driving licence with its image.
class DriverAccountEdit extends StatefulWidget {
  const DriverAccountEdit(this.session,
      {this.imagePicker = const PrivateImagePicker(), super.key});
  final SessionController session;
  final PrivateImagePicker imagePicker;
  @override
  State<DriverAccountEdit> createState() => _DriverAccountEditState();
}

class _DriverAccountEditState extends State<DriverAccountEdit> {
  final form = GlobalKey<FormState>();
  late final account = object(widget.session.profile['account']);
  late final driver = object(widget.session.profile['driver']);
  late final name = TextEditingController(text: text(account['fullName'], ''));
  late final phone = TextEditingController(text: text(account['phone'], ''));
  late final email = TextEditingController(text: text(account['email'], ''));
  late final licence =
      TextEditingController(text: text(driver['licenceNumber'], ''));
  late DateTime? expiry =
      DateTime.tryParse(text(driver['licenceExpiryDate'], ''));
  PrivateImage? image;
  bool busy = false;
  Object? error;

  @override
  void dispose() {
    for (final controller in [name, phone, email, licence]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> selectImage() async {
    if (busy) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final selected = await widget.imagePicker.pick(ImageSource.gallery);
      if (mounted && selected != null) setState(() => image = selected);
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> selectExpiry() async {
    final now = malaysiaNow();
    final selected = await showDatePicker(
      context: context,
      initialDate: expiry ?? DateTime(now.year, now.month, now.day),
      firstDate: DateTime(1900),
      lastDate: DateTime(2200),
    );
    if (mounted && selected != null) setState(() => expiry = selected);
  }

  Future<void> save() async {
    if (busy || !form.currentState!.validate() || expiry == null) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final number = licence.text.trim();
      final date = dateOnly(expiry!);
      final licenceChanged = image != null ||
          number != driver['licenceNumber'] ||
          date != driver['licenceExpiryDate'];
      await widget.session.repository.updateDriver(
        fullName: name.text.trim(),
        phone: phone.text.trim(),
        licence: licenceChanged
            ? {'licenceNumber': number, 'licenceExpiryDate': date}
            : null,
        image: image,
      );
      await widget.session.refresh();
      if (mounted) Navigator.pop(context);
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  String? Function(String?) required(String label) =>
      (value) => value == null || value.trim().isEmpty ? 'Enter $label' : null;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: const DdHeader('Edit profile'),
        body: Form(
            key: form,
            child: ProfileLayout(
              gap: 16,
              content: [
                DdTextField(
                    label: 'Full name',
                    controller: name,
                    enabled: !busy,
                    autofillHints: const [AutofillHints.name],
                    textInputAction: TextInputAction.next,
                    validator: required('Full name')),
                DdTextField(
                    label: 'Email',
                    controller: email,
                    readOnly: true,
                    helper:
                        'Your email is used to sign in and cannot be changed here.'),
                DdTextField(
                    label: 'Phone number',
                    controller: phone,
                    enabled: !busy,
                    keyboard: TextInputType.phone,
                    autofillHints: const [AutofillHints.telephoneNumber],
                    validator: (value) => (value?.trim().length ?? 0) > 30
                        ? 'Use at most 30 characters'
                        : null),
                const DdRule(),
                const DdSectionLabel('Driving licence'),
                DdTextField(
                    label: 'Driving licence number',
                    controller: licence,
                    enabled: !busy,
                    validator: required('Driving licence number')),
                DdInputButton(
                    label: 'Licence expiry',
                    value: expiry == null
                        ? 'Select licence expiry date'
                        : dayHeading(expiry!),
                    placeholder: expiry == null,
                    icon: DdIconData.calendar,
                    onTap: busy ? null : selectExpiry),
                DdInputButton(
                    label: 'Licence image',
                    value: image == null
                        ? 'Select replacement licence image'
                        : 'Replacement selected '
                            '(${image!.extension.toUpperCase()})',
                    placeholder: image == null,
                    icon: DdIconData.image,
                    onTap: busy ? null : selectImage),
                if (image case final selected?)
                  ClipRRect(
                    borderRadius: BorderRadius.circular(AppRadius.control),
                    child: Image.memory(selected.bytes,
                        height: 180,
                        fit: BoxFit.contain,
                        errorBuilder: (_, __, ___) => Text(
                            'This image could not be previewed.',
                            style:
                                AppText.sm.copyWith(color: AppColors.muted))),
                  ),
                if (error != null)
                  DdAlert(error.toString(),
                      icon: DdIconData.info, kind: DdAlertKind.bad),
              ],
              footer: DdButton('Save changes',
                  busy: busy, onPressed: busy || expiry == null ? null : save),
            )),
      );
}
