// Opt-in test for a DISPOSABLE Windows profile. See tests/installed/README.md.
// Installed plugin and actual library. No SDK doubles or replacement assets.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:otzaria/navigation/bloc/navigation_bloc.dart';
import 'package:otzaria/navigation/bloc/navigation_event.dart';
import 'package:otzaria/navigation/bloc/navigation_state.dart';
import 'package:otzaria/plugins/services/plugin_new_tab_page_registry.dart';
import 'package:otzaria/plugins/services/plugin_runtime_dispatcher.dart';
import 'package:otzaria/plugins/services/plugin_webview_runtime.dart';
import 'package:otzaria/tabs/bloc/tabs_bloc.dart';
import 'package:otzaria/tabs/bloc/tabs_event.dart';
import 'package:otzaria/tabs/models/combined_tab.dart';
import 'package:otzaria/tabs/models/tool_tab.dart';

import 'support/installed_plugin_app.dart';

void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  binding.framePolicy = LiveTestWidgetsFlutterBindingFramePolicy.fullyLive;
  testWidgets('Book Home 13 with installed Otzaria and two editions', (tester) async {
    if (!Platform.isWindows || !const bool.fromEnvironment('DISPOSABLE_BOOK_HOME')) {
      throw StateError('Requires a disposable Windows test account');
    }
    final context = await startInstalledProbeApp(tester);
    final tabs = context.read<TabsBloc>();
    const plugin = 'book-home';
    final dispatcher = PluginRuntimeDispatcher.instance;
    List<ToolTab> homes() => tabs.state.tabs.whereType<ToolTab>()
        .where((tab) => tab.toolId == plugin).toList();
    Future<void> until(String phase, FutureOr<bool> Function() test) async {
      final watch = Stopwatch()..start();
      while (!await test()) {
        if (watch.elapsed.inSeconds > 40) throw TimeoutException(phase);
        await tester.pump(const Duration(milliseconds: 80));
      }
    }
    Future<bool> js(ToolTab tab, String source) async {
      final webview = dispatcher.controllerOf(plugin, instanceId: tab.instanceId);
      if (webview == null || tabs.state.currentTab != tab) return false;
      return await webview.evaluateJavascript(
        source: '(() => {const el=s=>document.querySelector(s); $source})()',
      ).timeout(const Duration(seconds: 8)) == true;
    }
    Future<void> ready(ToolTab tab, String selector) => until(selector, () =>
        js(tab, 'return !!el(${jsonEncode(selector)})'));
    Future<void> act(ToolTab tab, String source) async {
      expect(await js(tab, '$source; return true'), isTrue, reason: source);
      await tester.pump();
    }
    Future<void> select(ToolTab tab) async {
      final index = tabs.state.tabs.indexOf(tab);
      expect(index, greaterThanOrEqualTo(0));
      tabs.add(SetCurrentTab(index));
      await ready(tab, '#restore-card');
    }
    Future<void> click(ToolTab tab, String selector) async {
      await ready(tab, selector);
      await act(tab, 'el(${jsonEncode(selector)}).click()');
    }
    Future<void> edit(ToolTab tab, String name) async {
      await act(tab, '''el('.card-shortcut').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))''');
      await ready(tab, '#groupDialog[open]');
      await act(tab, '''el('#groupName').value=${jsonEncode(name)};
        el('#groupName').dispatchEvent(new Event('input',{bubbles:true}))''');
    }
    Future<void> saved(ToolTab tab) => ready(tab, '#groupDialog:not([open])');
    expect(homes(), isEmpty);
    expect(tabs.state.tabs.whereType<CombinedTab>(), isEmpty);
    final first = ToolTab(toolId: plugin, title: 'דף הבית', allowMultipleInstances: true);
    tabs.add(AddTab(first));
    context.read<NavigationBloc>().add(NavigateToScreen(Screen.reading));
    await ready(first, '.card-shortcut-name');
    // The test never replaces an existing profile or creates fixture data
    // by writing to SDK storage. Require the seeded card and empty bin.
    expect(await js(first, '''
      return document.querySelectorAll('#content-scope-card option').length===2 &&
        el('.card-shortcut-name').textContent==='TEST-HOME-13' &&
        el('#restore-card').disabled && !el('#groupDialog').open &&
        !el('input[name=closeHome]').checked && el('input[name=newHome]').checked
    '''), isTrue);
    await until('native + owner', () => PluginNewTabPageRegistry.instance.activePluginId == plugin);
    await tester.tap(find.byTooltip('כרטיסייה חדשה').first);
    await until('one new home instance', () => homes().length == 2 && tabs.state.currentTab != first);
    final second = homes().singleWhere((tab) => tab != first);
    await ready(second, '.card-shortcut');
    expect(second.instanceId, isNot(first.instanceId));
    await edit(second, 'TEST-HOME-13-copy');
    await select(first);
    await edit(first, 'TEST-HOME-13-kept');
    await click(first, '#saveGroupButton');
    await saved(first);
    await select(second);
    await click(second, '#saveGroupButton');
    await ready(second, '#card-conflict:not(.hidden)');
    await click(second, '#card-copy-draft');
    await until('separate draft', () => js(second, "return el('#card-conflict').classList.contains('hidden')"));
    await click(second, '#saveGroupButton');
    await saved(second);
    await ready(second, '.card-shortcut-wrap:nth-child(2)');
    expect(await js(second, "return el('.card-shortcut-name').textContent==='TEST-HOME-13-kept'"), isTrue);
    await act(second, """document.querySelectorAll('.card-shortcut')[1].dispatchEvent(
        new MouseEvent('dblclick',{bubbles:true}))""");
    await click(second, '#deleteGroupButton');
    await click(second, '#deleteCardConfirmDialog[open] #deleteCardConfirmAccept');
    await ready(second, '#restore-card:not([disabled])');
    await click(second, '#add-card');
    await click(second, '#restore-card');
    await click(second, '#card-manager-accept');
    await ready(second, '#restore-card[disabled]');
    await ready(second, '.card-shortcut-wrap:nth-child(2)');
    await act(second, """
      el('#content-scope-card').value=el('#content-scope-card option:nth-child(2)').value;
      el('#content-scope-card').dispatchEvent(new Event('change',{bubbles:true}));
      if (!el('#content-regex-enabled').checked) el('#content-regex-enabled').click();
      if (!el('#content-regex-case-sensitive').checked) el('#content-regex-case-sensitive').click();
      el('#content-search').value='HOME13';
      el('#content-search').dispatchEvent(new Event('input',{bubbles:true}));
      el('#content-search-submit').click()
    """);
    await until('two edition hits', () => js(second, """
      return el('#content-search-results').getAttribute('aria-busy')==='false' &&
        document.querySelectorAll('.content-result').length===2
    """));
    await click(second, '.card-shortcut');
    await until('two separate pairs', () => tabs.state.tabs.whereType<CombinedTab>().length == 2);
    await select(second);
    await ready(second, '.card-shortcut:not([disabled])');
    expect(homes().length, 2);
    expect(tabs.state.tabs.whereType<CombinedTab>().length, 2);
    expect(await js(second, "return document.querySelectorAll('.card-shortcut').length===2"), isTrue);
  });
}
