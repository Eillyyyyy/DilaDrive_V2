import 'package:flutter/material.dart';
import '../../controllers/session_controller.dart';
import '../../repositories/transport_repository.dart';
import '../../widgets/common.dart';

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
    if (!form.currentState!.validate()) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await widget.session.login(email.text, password.text);
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('DilaDrive')),
      body: Form(
          key: form,
          child: Content([
            section(context, 'Sign in'),
            if (error != null || widget.session.notice != null)
              Text((error ?? widget.session.notice).toString(),
                  style: TextStyle(color: Theme.of(context).colorScheme.error)),
            field(email, 'Email',
                keyboard: TextInputType.emailAddress, required: true),
            TextFormField(
                controller: password,
                obscureText: !visible,
                autofillHints: const [AutofillHints.password],
                validator: (v) =>
                    v == null || v.isEmpty ? 'Enter your password' : null,
                decoration: InputDecoration(
                    labelText: 'Password',
                    suffixIcon: IconButton(
                      tooltip: visible ? 'Hide password' : 'Show password',
                      onPressed: () => setState(() => visible = !visible),
                      icon: Icon(visible
                          ? Icons.visibility_off_outlined
                          : Icons.visibility_outlined),
                    ))),
            FilledButton(
                onPressed: busy ? null : signIn,
                child: Text(busy ? 'Signing in…' : 'Sign in')),
            TextButton(
                onPressed: busy
                    ? null
                    : () => Navigator.push(
                        context,
                        MaterialPageRoute<void>(
                            builder: (_) =>
                                Registration(widget.session.repository))),
                child: const Text('Create a customer account')),
          ])));
}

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
  bool busy = false;
  bool submitted = false;
  @override
  void dispose() {
    for (final controller in inputs.values) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> submit() async {
    if (!form.currentState!.validate()) return;
    String value(String k) => inputs[k]!.text.trim();
    setState(() => busy = true);
    try {
      await widget.repo.register({
        'identity': {
          'fullName': value('fullName'),
          'email': value('email'),
          'phone': value('phone'),
          'password': inputs['password']!.text
        },
        'customer': {
          'type': corporate ? 'CORPORATE' : 'INDIVIDUAL',
          if (corporate)
            for (final key in [
              'companyName',
              'companyRegNo',
              'companyAddress',
              'contactPerson'
            ])
              key: value(key)
        },
      });
      if (mounted) setState(() => submitted = true);
    } catch (error) {
      if (mounted) notify(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Create account')),
      body: submitted
          ? Content([
              const StatusBadge('PENDING'),
              section(context, 'Registration submitted'),
              const Text(
                  'You can sign in now. Booking opens after an administrator verifies your account.'),
              FilledButton(
                  onPressed: () => Navigator.pop(context),
                  child: const Text('Back to sign in')),
            ])
          : Form(
              key: form,
              child: Content([
                SegmentedButton<bool>(
                    segments: const [
                      ButtonSegment(value: false, label: Text('Individual')),
                      ButtonSegment(value: true, label: Text('Corporate'))
                    ],
                    selected: {
                      corporate
                    },
                    onSelectionChanged: busy
                        ? null
                        : (value) => setState(() => corporate = value.single)),
                field(inputs['fullName']!, 'Full name', required: true),
                TextFormField(
                    controller: inputs['email'],
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(labelText: 'Email'),
                    validator: (v) =>
                        RegExp(r'^\S+@\S+\.\S+$').hasMatch(v?.trim() ?? '')
                            ? null
                            : 'Enter a valid email'),
                field(inputs['phone']!, 'Phone', keyboard: TextInputType.phone),
                TextFormField(
                    controller: inputs['password'],
                    obscureText: true,
                    maxLength: 72,
                    decoration: const InputDecoration(labelText: 'Password'),
                    validator: (v) => (v?.length ?? 0) < 12
                        ? 'Use at least 12 characters'
                        : null),
                if (corporate) ...[
                  field(inputs['companyName']!, 'Company name', required: true),
                  field(inputs['companyRegNo']!, 'Company registration number'),
                  field(inputs['companyAddress']!, 'Company address',
                      required: true),
                  field(inputs['contactPerson']!, 'Contact person',
                      required: true),
                ],
                FilledButton(
                    onPressed: busy ? null : submit,
                    child: Text(busy ? 'Submitting…' : 'Submit registration')),
              ])));
}
