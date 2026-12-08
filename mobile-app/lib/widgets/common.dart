import 'dart:async';

import 'package:flutter/material.dart';
import '../models/api_models.dart';
import '../theme/app_theme.dart';

void notify(BuildContext context, Object message) {
  if (context.mounted) {
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message.toString())));
  }
}

Future<bool> confirm(BuildContext context, String title, String message,
        {String action = 'Confirm'}) async =>
    await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
              title: Text(title),
              content: Text(message),
              actions: [
                TextButton(
                    onPressed: () => Navigator.pop(ctx, false),
                    child: const Text('Back')),
                FilledButton(
                    onPressed: () => Navigator.pop(ctx, true),
                    child: Text(action)),
              ],
            )) ??
    false;

class Content extends StatelessWidget {
  const Content(this.children, {super.key});
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => SafeArea(
          child: ListView(padding: const EdgeInsets.all(16), children: [
        for (final child in children)
          Padding(padding: const EdgeInsets.only(bottom: 12), child: child),
      ]));
}

class StatusBadge extends StatelessWidget {
  const StatusBadge(this.status, {super.key});
  final Object? status;
  @override
  Widget build(BuildContext context) {
    final (background, foreground) = switch (status) {
      'PENDING' || 'DRAFT' || 'ISSUED' => (
          AppColors.pending,
          AppColors.pendingText
        ),
      'ACTIVE' || 'VERIFIED' || 'APPROVED' || 'COMPLETED' => (
          AppColors.success,
          AppColors.successText
        ),
      'REJECTED' || 'EXPIRED' => (AppColors.error, AppColors.errorText),
      _ => (AppColors.softBlue, AppColors.primary),
    };
    return Align(
        widthFactor: 1,
        alignment: AlignmentDirectional.centerStart,
        child: DecoratedBox(
          decoration: BoxDecoration(
              color: background, borderRadius: BorderRadius.circular(12)),
          child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
              child: Text(statusLabel(status),
                  style: TextStyle(
                      color: foreground, fontWeight: FontWeight.w700))),
        ));
  }
}

class ErrorState extends StatelessWidget {
  const ErrorState(this.error, this.retry, {super.key});
  final Object error;
  final VoidCallback retry;
  @override
  Widget build(BuildContext context) => Content([
        ListTile(
            leading: const Icon(Icons.error_outline),
            title: Text(error.toString())),
        OutlinedButton(onPressed: retry, child: const Text('Retry')),
      ]);
}

class RemoteView<T> extends StatefulWidget {
  const RemoteView(
      {super.key,
      required this.load,
      required this.builder,
      this.loading,
      this.error});
  final Future<T> Function() load;
  final Widget Function(BuildContext, T, VoidCallback) builder;

  /// Optional redesigned loading and error states; the defaults stay as before.
  final Widget? loading;
  final Widget Function(Object error, VoidCallback retry)? error;
  @override
  State<RemoteView<T>> createState() => _RemoteViewState<T>();
}

class _RemoteViewState<T> extends State<RemoteView<T>> {
  late Future<T> future = widget.load();
  void reload() {
    if (!mounted) return;
    final next = Future<T>.sync(widget.load);
    // A fast failure can arrive before FutureBuilder subscribes in the next frame.
    unawaited(
        next.then<void>((_) {}, onError: (Object error, StackTrace stack) {}));
    setState(() {
      future = next;
    });
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<T>(
      future: future,
      builder: (context, state) {
        if (state.connectionState != ConnectionState.done) {
          return widget.loading ??
              const Center(child: CircularProgressIndicator());
        }
        if (state.hasError) {
          return widget.error?.call(state.error!, reload) ??
              ErrorState(state.error!, reload);
        }
        return widget.builder(context, state.requireData, reload);
      });
}

Widget section(BuildContext context, String title) => Text(title,
    style: Theme.of(context)
        .textTheme
        .titleLarge
        ?.copyWith(fontWeight: FontWeight.w700));

Widget field(TextEditingController controller, String label,
        {TextInputType? keyboard, bool required = false}) =>
    TextFormField(
        controller: controller,
        keyboardType: keyboard,
        decoration: InputDecoration(labelText: label),
        validator: required
            ? (value) =>
                value == null || value.trim().isEmpty ? 'Enter $label' : null
            : null);
