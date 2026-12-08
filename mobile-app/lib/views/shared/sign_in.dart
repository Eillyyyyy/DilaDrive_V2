import 'dart:convert';
import 'package:flutter/material.dart';
import '../../controllers/session_controller.dart';
import '../../models/api_models.dart';
import '../../repositories/transport_repository.dart';
import '../../theme/app_theme.dart';
import '../../widgets/dd.dart';

String? _emailError(String? value) {
  final email = value?.trim() ?? '';
  return email.length <= 255 &&
          RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(email)
      ? null
      : 'Enter a valid email address.';
}

/// Connection failures from the API client have status 0.
bool _offline(Object? error) => error is ApiFailure && error.status == 0;

/// The "D" mark and app name on the ocean background.
class _Brand extends StatelessWidget {
  const _Brand({required this.compact});
  final bool compact;
  @override
  Widget build(BuildContext context) {
    final mark = Container(
      width: compact ? 44 : 56,
      height: compact ? 44 : 56,
      alignment: Alignment.center,
      decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(compact ? 12 : 14)),
      child: Text('D',
          style: TextStyle(
              fontSize: compact ? 22 : 28,
              fontWeight: FontWeight.w800,
              color: AppColors.primary)),
    );
    final name = Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text('DilaDrive',
              style: TextStyle(
                  fontSize: compact ? 22 : 30,
                  height: 1.5,
                  fontWeight: FontWeight.w700,
                  letterSpacing: compact ? 0 : -0.3,
                  color: Colors.white)),
          SizedBox(height: compact ? 0 : 2),
          Text('Transport Management System',
              style: TextStyle(
                  fontSize: compact ? 13 : 14,
                  height: 1.5,
                  color: AppColors.onOcean)),
        ]);
    return Semantics(
      header: true,
      label: 'DilaDrive, Transport Management System',
      excludeSemantics: true,
      child: compact
          ? Row(children: [
              mark,
              const SizedBox(width: 12),
              // Large accessibility text wraps instead of overflowing.
              Flexible(child: name),
            ])
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [mark, const SizedBox(height: 14), name]),
    );
  }
}

/// Shared sign in for Customers and Drivers. There are no role tabs:
/// the backend role decides which app shell opens.
class SignIn extends StatefulWidget {
  const SignIn(this.session, {super.key});
  final SessionController session;
  @override
  State<SignIn> createState() => _SignInState();
}

class _SignInState extends State<SignIn> {
  final email = TextEditingController();
  final password = TextEditingController();
  final form = GlobalKey<FormState>();
  bool visible = false;
  bool busy = false;
  Object? error;

  @override
  void dispose() {
    email.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> signIn() async {
    // One request at a time: the button and Retry are inactive while busy.
    if (busy || !form.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    // The previous error stays visible while the retry runs, as on the
    // loading and error board.
    setState(() => busy = true);
    try {
      await widget.session.login(email.text, password.text);
      if (mounted) setState(() => error = null);
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget _banner() {
    final failure = error ?? widget.session.notice;
    if (failure == null) return const SizedBox.shrink();
    if (_offline(failure)) {
      return DdAlert('Check your connection and try again.',
          kind: DdAlertKind.bad,
          icon: DdIconData.offline,
          title: "Can't reach the server.",
          action: DdLink('Retry',
              // Stays red while a retry runs, but does not send a second request.
              onPressed: busy ? () {} : signIn,
              style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: AppColors.errorText)));
    }
    return DdAlert(failure.toString(),
        kind: error == null ? DdAlertKind.info : DdAlertKind.bad,
        icon: DdIconData.info);
  }

  @override
  Widget build(BuildContext context) {
    final alert = error != null || widget.session.notice != null;
    final sheet = Container(
      width: double.infinity,
      decoration: const BoxDecoration(
          color: AppColors.background,
          borderRadius: BorderRadius.vertical(
              top: Radius.circular(AppRadius.signInSheet))),
      padding: EdgeInsets.fromLTRB(24, alert ? 26 : 28, 24, alert ? 28 : 32),
      child: AutofillGroup(
        child: Form(
          key: form,
          child: DdStack(gap: alert ? 16 : 18, [
            Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Semantics(
                header: true,
                child: const Text('Welcome back',
                    style: TextStyle(
                        fontSize: 24,
                        height: 1.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primary)),
              ),
              if (!alert) ...[
                const SizedBox(height: 4),
                Text('Sign in to continue.',
                    style: AppText.body.copyWith(color: AppColors.muted)),
              ],
            ]),
            if (alert) _banner(),
            DdTextField(
                label: 'Email',
                controller: email,
                icon: DdIconData.mail,
                keyboard: TextInputType.emailAddress,
                autofillHints: const [AutofillHints.username],
                textInputAction: TextInputAction.next,
                enabled: !busy,
                validator: _emailError),
            DdTextField(
                label: 'Password',
                controller: password,
                icon: DdIconData.lock,
                obscure: !visible,
                onToggleObscure: () => setState(() => visible = !visible),
                autofillHints: const [AutofillHints.password],
                textInputAction: TextInputAction.done,
                onSubmitted: (_) => signIn(),
                enabled: !busy,
                validator: (v) =>
                    v == null || v.isEmpty ? 'Enter your password.' : null),
            Padding(
              padding: const EdgeInsets.only(top: 2),
              child: DdButton(busy ? 'Signing in…' : 'Sign In',
                  busy: busy, onPressed: signIn),
            ),
            Column(children: [
              Wrap(
                  alignment: WrapAlignment.center,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text('New customer? ',
                        style: AppText.sm.copyWith(color: AppColors.muted)),
                    DdLink('Create an account',
                        style: AppText.sm.copyWith(
                            color: AppColors.accent,
                            fontWeight: FontWeight.w600),
                        onPressed: busy
                            ? null
                            : () => Navigator.push(
                                context,
                                MaterialPageRoute<void>(
                                    builder: (_) => Registration(
                                        widget.session.repository)))),
                  ]),
              Text(
                  'Drivers: your account is created by DilaDrive. Sign in with the details you were given.',
                  textAlign: TextAlign.center,
                  style: AppText.xs.copyWith(color: AppColors.muted)),
            ]),
          ]),
        ),
      ),
    );
    return Scaffold(
      backgroundColor: AppColors.primary,
      body: LayoutBuilder(
        builder: (context, box) => SingleChildScrollView(
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: box.maxHeight),
            child: IntrinsicHeight(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    SafeArea(
                      bottom: false,
                      child: Padding(
                        padding:
                            EdgeInsets.fromLTRB(28, alert ? 48 : 72, 28, 24),
                        child: _Brand(compact: alert),
                      ),
                    ),
                    const Spacer(),
                    sheet,
                  ]),
            ),
          ),
        ),
      ),
    );
  }
}

/// Customer registration for Individual and Corporate accounts.
class Registration extends StatefulWidget {
  const Registration(this.repo, {super.key});
  final TransportRepository repo;
  @override
  State<Registration> createState() => _RegistrationState();
}

class _RegistrationState extends State<Registration> {
  final form = GlobalKey<FormState>();
  final inputs = <String, TextEditingController>{
    for (final k in [
      'fullName',
      'email',
      'phone',
      'password',
      'companyName',
      'companyRegNo',
      'companyAddress',
      'contactPerson',
    ])
      k: TextEditingController()
  };
  bool corporate = false;
  bool showPassword = false;
  bool busy = false;
  bool submitted = false;
  String? submissionError;
  String? duplicateEmail;
  @override
  void dispose() {
    for (final controller in inputs.values) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> submit() async {
    if (busy || !form.currentState!.validate()) return;
    String value(String k) => inputs[k]!.text.trim();
    setState(() {
      busy = true;
      submissionError = null;
    });
    try {
      await widget.repo.register(
        // The Corporate board has one person name: the contact person, who
        // is also the account holder.
        fullName: corporate ? value('contactPerson') : value('fullName'),
        email: value('email'),
        phone: value('phone'),
        password: inputs['password']!.text,
        corporate: corporate,
        companyName: value('companyName'),
        companyRegNo: value('companyRegNo'),
        companyAddress: value('companyAddress'),
        contactPerson: value('contactPerson'),
      );
      if (mounted) setState(() => submitted = true);
    } catch (error) {
      if (mounted) {
        setState(() {
          if (error is ApiFailure && error.status == 409) {
            duplicateEmail = 'This email address is already registered.';
          } else {
            submissionError = error.toString();
          }
        });
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  String? _required(String? v, String message) =>
      v == null || v.trim().isEmpty ? message : null;

  String? _phone(String? v) {
    final value = v?.trim() ?? '';
    if (value.isEmpty) return null;
    if (value.length > 30) return 'Use at most 30 characters.';
    final digits = value.replaceAll(RegExp(r'\D'), '');
    return digits.length < 9 || !RegExp(r'^[0-9+\-\s()]+$').hasMatch(value)
        ? 'Enter a valid phone number.'
        : null;
  }

  String? _password(String? v) {
    final value = v ?? '';
    if (value.trim().isEmpty || value.length < 12) {
      return 'Use at least 12 characters.';
    }
    if (utf8.encode(value).length > 72 ||
        value.contains(String.fromCharCode(0))) {
      return 'Use at most 72 UTF-8 bytes and no null characters.';
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    if (submitted) {
      return RegistrationSubmitted(
          corporate: corporate, email: inputs['email']!.text.trim());
    }
    Widget field(String key, String label,
            {String? hint,
            TextInputType? keyboard,
            FormFieldValidator<String>? validator,
            String? errorText,
            ValueChanged<String>? onChanged,
            int maxLines = 1,
            double minHeight = AppSizes.input}) =>
        DdTextField(
            label: label,
            controller: inputs[key]!,
            hint: hint,
            keyboard: keyboard,
            validator: validator,
            errorText: errorText,
            onChanged: onChanged,
            enabled: !busy,
            maxLines: maxLines,
            minHeight: minHeight);
    final email = field('email', 'Email',
        hint: corporate ? 'name@company.com' : 'name@example.com',
        keyboard: TextInputType.emailAddress,
        validator: _emailError,
        errorText: duplicateEmail, onChanged: (_) {
      if (duplicateEmail != null) setState(() => duplicateEmail = null);
    });
    final phone = field('phone', 'Phone number',
        hint: '012-000 0000', keyboard: TextInputType.phone, validator: _phone);
    final password = DdTextField(
        label: 'Password',
        controller: inputs['password']!,
        hint: 'Create a password',
        obscure: !showPassword,
        onToggleObscure: () => setState(() => showPassword = !showPassword),
        enabled: !busy,
        validator: _password);
    return Scaffold(
      appBar: DdHeader('Create account',
          backLabel: 'Back to sign in',
          onBack: busy ? () {} : () => Navigator.pop(context)),
      body: Form(
        key: form,
        child: LayoutBuilder(
          builder: (context, box) => SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: box.maxHeight - 32),
              child: IntrinsicHeight(
                child: DdStack(gap: 16, [
                  DdSegmented<bool>(
                      segments: const [
                        (false, 'Individual'),
                        (true, 'Corporate')
                      ],
                      selected: corporate,
                      onChanged: busy
                          ? null
                          : (value) => setState(() => corporate = value)),
                  if (submissionError != null)
                    DdAlert(submissionError!,
                        kind: DdAlertKind.bad, icon: DdIconData.info),
                  if (corporate) ...[
                    const DdSectionLabel('Company'),
                    field('companyName', 'Company name',
                        validator: (v) =>
                            _required(v, 'Enter the company name.')),
                    field('companyRegNo', 'Company registration number',
                        hint: 'e.g. 202001000000'),
                    field('companyAddress', 'Company address',
                        hint: 'Street, city, state',
                        maxLines: 4,
                        minHeight: 84,
                        validator: (v) =>
                            _required(v, 'Enter the company address.')),
                    const Padding(
                        padding: EdgeInsets.only(top: 4),
                        child: DdSectionLabel('Contact person')),
                    field('contactPerson', 'Contact person',
                        hint: 'Full name',
                        validator: (v) =>
                            _required(v, 'Enter the contact person.')),
                  ] else
                    field('fullName', 'Full name',
                        validator: (v) =>
                            _required(v, 'Enter your full name.')),
                  email,
                  phone,
                  password,
                  DdAlert(
                      corporate
                          ? 'Your company is reviewed by our team before you can make bookings.'
                          : 'Your account is reviewed by our team before you can make bookings.',
                      icon: DdIconData.info),
                  const Spacer(),
                  DdButton(busy ? 'Submitting…' : 'Submit registration',
                      busy: busy, onPressed: submit),
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Shown only after the backend accepted the registration.
class RegistrationSubmitted extends StatelessWidget {
  const RegistrationSubmitted(
      {required this.corporate, required this.email, super.key});
  final bool corporate;
  final String email;
  @override
  Widget build(BuildContext context) => Scaffold(
        body: SafeArea(
          child: LayoutBuilder(
            builder: (context, box) => SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: box.maxHeight - 64),
                child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Center(
                        child: Container(
                          width: 64,
                          height: 64,
                          alignment: Alignment.center,
                          decoration: const BoxDecoration(
                              color: AppColors.pending, shape: BoxShape.circle),
                          child: const DdIcon(DdIconData.clock,
                              size: 30, color: AppColors.pendingText),
                        ),
                      ),
                      const SizedBox(height: 20),
                      Semantics(
                          header: true,
                          child: const Text('Registration submitted',
                              textAlign: TextAlign.center,
                              style: AppText.title)),
                      const SizedBox(height: 8),
                      Text(
                          'Our team will verify your account. You will get a notification once it is approved, then you can start booking.',
                          textAlign: TextAlign.center,
                          style: AppText.body.copyWith(color: AppColors.muted)),
                      const SizedBox(height: 20),
                      DdCard(
                        child: DdStack([
                          Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text('Status',
                                    style: AppText.body
                                        .copyWith(color: AppColors.muted)),
                                DdBadge('Pending', tone: statusTone('PENDING')),
                              ]),
                          DdKeyValue('Account type',
                              corporate ? 'Corporate' : 'Individual'),
                          DdKeyValue('Email', email),
                        ]),
                      ),
                      const SizedBox(height: 20),
                      DdButton('Back to sign in',
                          onPressed: () => Navigator.pop(context)),
                    ]),
              ),
            ),
          ),
        ),
      );
}
