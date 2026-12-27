(() => {
  'use strict';

  const dismissHomeTooltip = installHomeTooltips();

  // Native WebView title balloons can lose their screen-relative anchor.
  // Keep the tooltip inside the plugin, using the anchor's viewport coordinates.
  function installHomeTooltips() {
    const tip = document.createElement('div');
    tip.id = 'home-tooltip';
    tip.setAttribute('role', 'tooltip');
    tip.dataset.i18nSkip = 'true'; // The trigger attribute is already localized.
    tip.hidden = true;
    document.body.append(tip);

    let anchor = null, timer = null, showing = false, topLayer = false;
    const observer = new MutationObserver(() => {
      if (anchor && !validAnchor()) dismiss();
      else if (showing) place();
    });

    function target(node) {
      return node instanceof Element ? node.closest('[data-tooltip]') : null;
    }

    function validAnchor() {
      if (!anchor?.isConnected || !anchor.dataset.tooltip?.trim() ||
          document.visibilityState === 'hidden' || !runtimeBackgroundActive()) return false;
      const dialogs = [...document.querySelectorAll('dialog[open]')];
      if (dialogs.length && !anchor.closest('dialog[open]')) return false;
      const rect = anchor.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 &&
        rect.left < window.innerWidth && rect.top < window.innerHeight &&
        getComputedStyle(anchor).visibility === 'visible';
    }

    function dismiss() {
      if (!anchor && !showing && timer === null) return;
      clearTimeout(timer);
      timer = null;
      observer.disconnect();
      if (anchor && showing) {
        const ids = (anchor.getAttribute('aria-describedby') || '').split(/\s+/)
          .filter(id => id && id !== tip.id);
        if (ids.length) anchor.setAttribute('aria-describedby', ids.join(' '));
        else anchor.removeAttribute('aria-describedby');
      }
      if (topLayer) tip.hidePopover();
      topLayer = false;
      tip.removeAttribute('popover');
      tip.hidden = true;
      anchor = null;
      showing = false;
      // A removed dialog can own the previous tooltip. Do not retain it.
      if (tip.parentElement !== document.body) document.body.append(tip);
    }

    function place() {
      if (!validAnchor()) { dismiss(); return; }
      const message = anchor.dataset.tooltip.trim();
      if (tip.textContent !== message) tip.textContent = message;
      const rect = anchor.getBoundingClientRect();
      const dialog = anchor.closest('dialog[open]');
      // In older engines without the Popover API, stay inside the modal's
      // visible bounds. A normal fixed element cannot escape its top layer.
      const bounds = !topLayer && dialog ? dialog.getBoundingClientRect() :
        {left:0, top:0, right:window.innerWidth, bottom:window.innerHeight};
      const left = Math.max(0, bounds.left) + 8;
      const right = Math.min(window.innerWidth, bounds.right) - 8;
      const top = Math.max(0, bounds.top) + 8;
      const bottom = Math.min(window.innerHeight, bounds.bottom) - 8;
      tip.style.maxWidth = Math.max(1, Math.min(420, right - left)) + 'px';
      tip.style.maxHeight = Math.max(1, bottom - top) + 'px';
      const width = tip.offsetWidth, height = tip.offsetHeight;
      const x = Math.max(left, Math.min(rect.left + (rect.width - width) / 2, right - width));
      const gap = 8;
      const below = rect.bottom + gap;
      const above = rect.top - gap - height;
      const preferred = below + height <= bottom || rect.top - top < bottom - rect.bottom ? below : above;
      const y = Math.max(top, Math.min(preferred, bottom - height));
      tip.style.left = Math.round(x) + 'px';
      tip.style.top = Math.round(y) + 'px';
    }

    function show() {
      timer = null;
      if (!validAnchor()) { dismiss(); return; }
      const parent = anchor.closest('dialog[open]') || document.body;
      parent.append(tip);
      tip.hidden = false;
      if (typeof tip.showPopover === 'function') {
        tip.setAttribute('popover', 'manual');
        try { tip.showPopover(); topLayer = true; }
        catch { tip.removeAttribute('popover'); }
      }
      showing = true;
      const ids = (anchor.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      if (!ids.includes(tip.id)) anchor.setAttribute('aria-describedby', [...ids, tip.id].join(' '));
      place();
    }

    function schedule(node) {
      if (node === anchor) return;
      dismiss();
      if (!node?.dataset.tooltip?.trim()) return;
      anchor = node;
      if (!validAnchor()) { dismiss(); return; }
      // Observe only while a tooltip is pending or visible. This also clears
      // it if a shortcut is rebuilt, a dialog closes, or a preference changes.
      observer.observe(document.body, { childList:true, subtree:true, attributes:true,
        attributeFilter:['data-tooltip','open','hidden','class','dir'] });
      timer = setTimeout(show, 500);
    }

    document.addEventListener('pointerover', event => {
      if (event.pointerType !== 'touch') schedule(target(event.target));
    });
    document.addEventListener('pointerout', event => {
      if (event.pointerType !== 'touch' && target(event.target) === anchor &&
          target(event.relatedTarget) !== anchor) dismiss();
    });
    document.addEventListener('focusin', event => {
      if (event.target instanceof Element && event.target.matches(':focus-visible')) schedule(target(event.target));
    });
    document.addEventListener('focusout', event => { if (target(event.target) === anchor) dismiss(); });
    // Do not consume Escape or any navigation key.
    document.addEventListener('keydown', dismiss, true);
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('scroll', dismiss, true);
    document.addEventListener('visibilitychange', dismiss);
    window.addEventListener('blur', dismiss);
    window.addEventListener('pagehide', dismiss);
    window.addEventListener('resize', dismiss);
    return dismiss;
  }

  const MIN_QUERY_LENGTH = 2;
  // Otzaria's native SearchBooks handler does not invoke its title matcher
  // until the query has at least three characters. Keep the plugin's shorter
  // threshold for its independent path/reference resolvers, but mirror the
  // native threshold for library.findBooks.
  const NATIVE_TITLE_MIN_QUERY_LENGTH = 3;
  // Request a broad native title-search window. The host remains responsible
  // for its own internal search limits; the plugin does not truncate the
  // returned native result array before displaying it.
  // Keep the plugin's independent folder/path scan bounded. Native title
  // results have a separate ceiling below so this safety cap cannot truncate
  // Otzaria's ranked title matches.
  const SEARCH_LIMIT = 1000;
  // library.findBooks runs Otzaria's own ranked matcher and applies .take(limit)
  // only after matching. Request the complete native match set; this does not
  // turn a non-empty query into a whole-library enumeration.
  const NATIVE_TITLE_SEARCH_LIMIT = Number.MAX_SAFE_INTEGER;
  const SEARCH_DELAY_MS = 105;
  const HIDDEN_PLUGIN_KEYS_STORAGE = 'home_page_hidden_plugins_v1';
  let hiddenPluginKeys = new Set();
  let hiddenPluginPreferencesLoaded = false;
  let hiddenPluginPreferencesPromise = null;
  let hiddenPluginPreferencesSaving = false;
  let pluginInstalledSyncPromise = null;
  let pluginInstalledSyncPending = false;
  const CARDS_STORAGE_KEY = 'home_page_cards_v1';
  const CARDS_SCHEMA_VERSION = 3;
  const CONTENT_SEARCH_SETTINGS_KEY = 'home_page_content_search_settings_v1';
  const CONTENT_SEARCH_HISTORY_KEY = 'home_page_content_search_history_v1';
  const CONTENT_SEARCH_HISTORY_LIMIT = 30;
  const CONTENT_SAVED_KEY = 'home_page_saved_searches_v1';
  const searchUI = (id) => document.getElementById('content-' + id);
  const CARD_SEARCH_DELAY_MS = 105;
  const CLOSED_HISTORY_LIMIT = 100;
  const CARD_BOOK_TYPES = new Set(['text', 'pdf', 'epub', 'docx', 'external']);
  const uiLocale = () => window.HomeI18n?.language === 'en' ? 'en-US' : 'he-IL';

  const input = document.getElementById('book-search');
  const form = document.getElementById('search-form');
  const results = document.getElementById('results');
  const status = document.getElementById('search-status');
  const pluginShortcuts = document.getElementById('plugin-shortcuts');
  const pluginsStatus = document.getElementById('plugins-status');
  const showHiddenPluginsWrap = document.getElementById('show-hidden-plugins-wrap');
  const showHiddenPluginsButton = document.getElementById('show-hidden-plugins');
  const hiddenPluginsDialog = document.getElementById('hiddenPluginsDialog');
  const hiddenPluginsGrid = document.getElementById('hiddenPluginsGrid');
  const hiddenPluginsEmpty = document.getElementById('hiddenPluginsEmpty');
  const hiddenPluginsShowButton = document.getElementById('hiddenPluginsShowButton');
  const hiddenPluginsCancelButton = document.getElementById('hiddenPluginsCancelButton');
  const closedHistoryList = document.getElementById('closed-history-list');
  const closedHistoryStatus = document.getElementById('closed-history-status');
  const closedHistoryLoadMoreButton = document.getElementById('closed-history-load-more');
  const refreshClosedHistoryButton = document.getElementById('refresh-closed-history');
  const cardShortcuts = document.getElementById('card-shortcuts');
  const cardShortcutIconTemplate = document.getElementById('cardShortcutIconTemplate');
  const cardsStatus = document.getElementById('cards-status');
  const addCardButton = document.getElementById('add-card');
  const addCardWrap = document.getElementById('add-card-wrap');
  const addCardMenu = document.getElementById('add-card-menu');
  const showHiddenCardMenuItem = document.getElementById('show-hidden-card-menu-item');
  const hiddenCardsDialog = document.getElementById('hiddenCardsDialog');
  const hiddenCardsGrid = document.getElementById('hiddenCardsGrid');
  const hiddenCardsEmpty = document.getElementById('hiddenCardsEmpty');
  const hiddenCardsShowButton = document.getElementById('hiddenCardsShowButton');
  const hiddenCardsCancelButton = document.getElementById('hiddenCardsCancelButton');
  const hiddenCardsCloseButton = document.getElementById('hiddenCardsCloseButton');
  const cardEditor = document.getElementById('groupDialog');
  const cardEditorForm = document.getElementById('groupForm');
  const cardEditorTitle = document.getElementById('dialogTitle');
  const cardName = document.getElementById('groupName');
  const cardBooks = document.getElementById('booksEditor');
  const cardBookSearch = document.getElementById('bookNameInput');
  const cardBookResults = document.getElementById('bookSuggestions');
  const cardLinks = document.getElementById('linksInput');
  const cardBooksCount = document.getElementById('booksCount');
  const cardConflictDefault = document.getElementById('groupConflictDefault');
  const advancedCardOptionsButton = document.getElementById('advancedCardOptionsButton');
  const advancedCardOptions = document.getElementById('advancedCardOptions');
  const addCardLayoutRuleButton = document.getElementById('addCardLayoutRuleButton');
  const cardLayoutRules = document.getElementById('cardLayoutRules');
  const cardLayoutRulesEmpty = document.getElementById('cardLayoutRulesEmpty');
  const cardEditorStatus = cardsStatus;
  const deleteCardButton = document.getElementById('deleteGroupButton');
  const cardBookTemplate = document.getElementById('bookCardTemplate');
  const cardNameError = document.getElementById('groupNameError');
  const cardDraftsNotice = document.getElementById('suspendedDraftsNotice');
  const cardDraftsMessage = document.getElementById('suspendedDraftsMessage');
  const restoreCardDraftButton = document.getElementById('restorePreviousDraftButton');
  const cardPreviewDialog = document.getElementById('bookPreviewDialog');
  const cardPreviewTitle = document.getElementById('previewBookTitle');
  const cardPreviewDetails = document.getElementById('previewBookDetails');
  const cardPreviewContent = document.getElementById('previewBookContent');
  const cardPreviewTocLabel = document.getElementById('previewTocLabel');
  const cardPreviewTocSelect = document.getElementById('previewTocSelect');
  const cardPreviewCancel = document.getElementById('previewCancelButton');
  const cardPreviewNext = document.getElementById('previewNextButton');
  const cardPreviewAdd = document.getElementById('previewAddButton');
  const cardPendingDialog = document.getElementById('pendingLinksDialog');
  const cardPendingTitle = document.getElementById('pendingInputTitle');
  const cardPendingMessage = document.getElementById('pendingInputMessage');
  const cardPendingOk = document.getElementById('pendingLinksOkButton');
  const cardEmptyDialog = document.getElementById('emptyCardDialog');
  const cardEmptyMessage = document.getElementById('emptyCardMessage');
  const cardEmptyContinue = document.getElementById('emptyCardContinueButton');
  const cardEmptyDelete = document.getElementById('emptyCardDeleteButton');
  const studyLinksImportDialog = document.getElementById('studyLinksImportDialog');
  const studyLinksImportHelp = document.getElementById('studyLinksImportHelp');
  const studyLinksImportGrid = document.getElementById('studyLinksImportGrid');
  const studyLinksImportCancel = document.getElementById('studyLinksImportCancel');
  const studyLinksImportAccept = document.getElementById('studyLinksImportAccept');
  const deleteCardConfirmDialog = document.getElementById('deleteCardConfirmDialog');
  const deleteCardConfirmMessage = document.getElementById('deleteCardConfirmMessage');
  const deleteCardConfirmCancel = document.getElementById('deleteCardConfirmCancel');
  const deleteCardConfirmAccept = document.getElementById('deleteCardConfirmAccept');
  const cardNameConflictDialog = document.getElementById('groupNameConflictDialog');
  const cardNameConflictMessage = document.getElementById('groupNameConflictMessage');
  const cardNameConflictInput = document.getElementById('groupNameConflictInput');
  const cardNameConflictError = document.getElementById('groupNameConflictError');
  const cardNameConflictCancel = document.getElementById('groupNameConflictCancel');
  const cardNameConflictKeep = document.getElementById('groupNameConflictKeep');
  const cardNameConflictRename = document.getElementById('groupNameConflictRename');
  const toolbarCardDialog = document.getElementById('toolbarCardDialog');
  const toolbarBookDetails = document.getElementById('toolbarBookDetails');
  const toolbarCardSearch = document.getElementById('toolbarCardSearch');
  const toolbarCardList = document.getElementById('toolbarCardList');
  const toolbarCardEmpty = document.getElementById('toolbarCardEmpty');
  const toolbarCardCancel = document.getElementById('toolbarCardCancel');
  const referencePersonalBooksToggle = document.getElementById('include-personal-reference-books');
  const contentNativeSearchButton = document.getElementById('content-search-native-button');
  const contentSearchForm = document.getElementById('content-search-form');
  const contentSearchInput = document.getElementById('content-search');
  const contentSearchClearButton = document.getElementById('content-search-clear-button');
  const contentSearchHistoryButton = document.getElementById('content-search-history-button');
  const contentSearchHistoryPanel = document.getElementById('content-search-history');
  const contentSettingsButton = document.getElementById('content-search-settings-button');
  const contentSettingsPanel = document.getElementById('content-search-settings');
  const contentSearchStatus = document.getElementById('content-search-status');
  const contentBookCountsPanel = document.getElementById('content-book-counts-panel');
  const contentBookCountsSummary = document.getElementById('content-book-counts-summary');
  const contentBookCountsList = document.getElementById('content-book-counts-list');
  const contentSearchResults = document.getElementById('content-search-results');
  const contentSearchLoadMore = document.getElementById('content-search-load-more');
  const contentSearchPrevious = document.getElementById('content-search-previous');
  const contentSearchPageStatus = document.getElementById('content-search-page-status');
  const contentAnyOrder = document.getElementById('content-any-order');
  const contentRegexEnabled = document.getElementById('content-regex-enabled');
  const contentRegexOptions = document.getElementById('content-regex-options');
  const contentRegexCaseSensitive = document.getElementById('content-regex-case-sensitive');
  const contentSettingElements = {
    wordMatchMode: document.getElementById('content-word-match'),
    wordMatchCount: document.getElementById('content-word-count'),
    proximityScope: document.getElementById('content-proximity-scope'),
    distance: document.getElementById('content-distance'),
    order: document.getElementById('content-order'),
    grouping: document.getElementById('content-grouping'),
    negativeQuery: document.getElementById('content-negative-query'),
    negativeProximityScope: document.getElementById('content-negative-proximity-scope'),
    negativeDistance: document.getElementById('content-negative-distance'),
    limit: document.getElementById('content-limit'),
    facets: document.getElementById('content-facets'),
    includeBookCounts: document.getElementById('content-book-counts')
  };
  const contentModeSwitch = document.getElementById('content-search-mode');
  const contentModeButtons = [...contentModeSwitch.querySelectorAll('[data-mode]')];
  const contentModeHelp = document.getElementById('content-mode-help');
  const contentWordMatchRow = document.getElementById('content-word-match-row');
  const contentWordCountRow = document.getElementById('content-word-count-row');
  const contentProximityRow = document.getElementById('content-proximity-row');
  const contentDistanceRow = document.getElementById('content-distance-row');
  const contentDistanceLabel = document.getElementById('content-distance-label');
  const contentNegativeRow = document.getElementById('content-negative-row');
  const contentWordOptionsFieldset = document.getElementById('content-word-options-fieldset');
  const contentWordOptions = document.getElementById('content-word-options');
  const contentPerWordFieldset = document.getElementById('content-per-word-fieldset');
  const contentPerWordOptions = document.getElementById('content-per-word-options');
  const contentNegativeFieldset = document.getElementById('content-negative-fieldset');
  const contentNegativeOptions = document.getElementById('content-negative-options');
  const contentNegativePerWordOptions = document.getElementById('content-negative-per-word-options');
  const contentNegativeDistanceLabel = document.getElementById('content-negative-distance-label');
  const contentEngineFieldset = document.getElementById('content-engine-fieldset');
  const contentResetSettings = document.getElementById('content-reset-settings');
  const contentScopeButton = document.getElementById('content-scope-button');
  const contentScopeLabel = document.getElementById('content-scope-label');
  const contentScopeMenu = document.getElementById('content-scope-menu');
  const contentScopeSearch = document.getElementById('content-scope-search');
  const contentScopeResults = document.getElementById('content-scope-results');
  const contentScopeEra = document.getElementById('content-scope-era');
  const contentScopeCard = document.getElementById('content-scope-card');
  const contentScopeBase = document.getElementById('content-scope-base');
  const contentScopeChips = document.getElementById('content-scope-chips');
  const importStudyLinksButton = document.getElementById('import-study-links');

  let debounceTimer = null;
  let searchSequence = 0;
  let openingBookId = null;
  let currentBooks = [];
  let activeResultIndex = -1;
  let cards = [];
  let activeCardsSave = null;
  let pendingCardsSave = null;
  let cardsSaveRevision = 0;
  let loadedCardsLocalSnapshot = null;
  let cardsFutureStorageBlocked = false;
  let editingCardId = null;
  let editorOriginalCard = null;
  let editingCardBooks = [];
  let cardSearchTimer = null;
  let cardSearchSequence = 0;
  let editingConflictDefault = 'ask';
  let editingCardLayoutRules = [];
  let draggingEditorBookIndex = null;
  let libraryTreeCache = null;
  let libraryTreePromise = null;
  let libraryTreeSequence = 0;
  const LIBRARY_CACHE_TTL_MS = 5 * 60 * 1000;
  const LIBRARY_PATH_MAX_BOOKS = 100000;
  const LIBRARY_PATH_MAX_CHARACTERS = 16 * 1024 * 1024;
  const METADATA_CACHE_LIMIT = 256;
  const METADATA_CACHE_MAX_BYTES = 2 * 1024 * 1024;
  const METADATA_MAX_CONCURRENT = 4;
  const METADATA_QUEUE_LIMIT = 64;
  let libraryTreeExpiresAt = 0;
  let libraryTreeUnavailable = false;
  let libraryTreeRetryAfter = 0;
  let libraryMetadataBytes = 0;
  let libraryMetadataActive = 0;
  const libraryMetadataCache = new Map();
  const libraryMetadataPending = new Map();
  const libraryMetadataQueue = [];
  let runtimeGeneration = 0;
  let runtimePaused = false;
  let permissionsRevision = 0;
  let referenceFinderSettingsPromise = null;
  let referenceFinderSettingsRevision = 0;
  let contentSearchSequence = 0;
  const CONTENT_PAGE_MAX_ROWS = 200;
  const CONTENT_PAGE_CACHE_LIMIT = 3;
  const CONTENT_RENDER_ROWS_PER_FRAME = 12;
  const CONTENT_RENDER_BUDGET_MS = 6;
  const CONTENT_PAGE_CACHE_TTL_MS = 5 * 60 * 1000;
  let contentSearchOperation = null;
  let contentSearchHostVersion = '';
  let nativeAnyOrderSupported = null;
  const contentHighlightPlans = new Map();
  let contentSettingsReadyPromise = null;
  let contentHistoryReadyPromise = null;
  let contentSettingsRevision = 0;
  let contentHistoryRevision = 0;
  let contentSearchOptionsReady = false;
  let contentSettingsLoaded = false;
  let contentHistoryLoaded = false;
  const contentSettingsChangedFields = new Set();
  let contentSettingsInitialForm = null;
  let contentBookCountsVisibleLimit = 100;
  let activeContentIterator = null;
  let contentSearchRenderQueue = [];
  let contentSearchRenderFrame = 0;
  let contentSearchRenderWaiters = [];
  let contentSearchResultKeys = new Set();
  let contentSearchMeta = {
    total: null, groupCount: null, truncated: false,
    limit: 0, offset: 0, facets: [], bookCounts: [], pageResultCount: 0
  };
  let contentSearchLoadingMore = false;
  let contentSearchBasePayload = null;
  // The query that actually produced the currently displayed results.
  // It may differ from the text in the input after keyboard-layout correction.
  let contentSearchEffectiveQuery = '';


  // Home-page keyboard navigation state. This is intentionally separate from
  // combobox/result-list navigation so arrows inside open search results keep
  // their existing behavior.
  const homeKeyboardNavState = {
    lastMainSection: 'book-search',
    lastPluginIndex: 0,
    lastCardIndex: 0,
    lastHistoryIndex: 0,
    historyReturnElement: null,
    historyEntryKey: null
  };

  function homeNavVisible(element) {
    if (!(element instanceof HTMLElement)) return false;
    if (element.hidden || element.disabled) return false;
    if (element.closest('.hidden')) return false;
    const style = getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }

  function homeNavHistoryItems() {
    return [...closedHistoryList.querySelectorAll('.closed-history-item')].filter(homeNavVisible);
  }

  function homeNavPluginItems() {
    return [...pluginShortcuts.querySelectorAll('.plugin-shortcut, #show-hidden-plugins')].filter(homeNavVisible);
  }

  function homeNavCardItems() {
    return [...cardShortcuts.querySelectorAll('.card-shortcut, #add-card')].filter(homeNavVisible);
  }

  function homeNavSectionItems(section) {
    if (section === 'book-search') return homeNavVisible(input) ? [input] : [];
    if (section === 'content-search') return homeNavVisible(contentSearchInput) ? [contentSearchInput] : [];
    if (section === 'plugins') return homeNavPluginItems();
    if (section === 'cards') return homeNavCardItems();
    return [];
  }

  function homeNavRecordMainFocus(element) {
    if (element === input) {
      homeKeyboardNavState.lastMainSection = 'book-search';
      return;
    }
    if (element === contentSearchInput) {
      homeKeyboardNavState.lastMainSection = 'content-search';
      return;
    }
    const plugins = homeNavPluginItems();
    const pluginIndex = plugins.indexOf(element);
    if (pluginIndex >= 0) {
      homeKeyboardNavState.lastMainSection = 'plugins';
      homeKeyboardNavState.lastPluginIndex = pluginIndex;
      return;
    }
    const cardsNow = homeNavCardItems();
    const cardIndex = cardsNow.indexOf(element);
    if (cardIndex >= 0) {
      homeKeyboardNavState.lastMainSection = 'cards';
      homeKeyboardNavState.lastCardIndex = cardIndex;
    }
  }

  function homeNavFocus(element) {
    if (!homeNavVisible(element)) return false;
    element.focus({ preventScroll: true });
    element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    homeNavRecordMainFocus(element);
    return true;
  }

  function homeNavFocusSection(section, preferredIndex = 0) {
    const items = homeNavSectionItems(section);
    if (!items.length) return false;
    let index = 0;
    if (section === 'plugins') index = Math.min(items.length - 1, Math.max(0, homeKeyboardNavState.lastPluginIndex));
    else if (section === 'cards') index = Math.min(items.length - 1, Math.max(0, homeKeyboardNavState.lastCardIndex));
    else index = Math.min(items.length - 1, Math.max(0, preferredIndex));
    return homeNavFocus(items[index]);
  }

  function homeNavMainSequence() {
    return ['book-search', 'content-search', 'plugins', 'cards'];
  }

  function homeNavMoveVerticalFromMain(element, direction) {
    homeNavRecordMainFocus(element);
    const sections = homeNavMainSequence();
    const current = homeKeyboardNavState.lastMainSection;
    let index = sections.indexOf(current);
    if (index < 0) index = 0;
    for (let next = index + direction; next >= 0 && next < sections.length; next += direction) {
      if (homeNavFocusSection(sections[next])) return true;
    }
    return false;
  }

  function homeNavCenter(element) {
    const rect = element.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, h: rect.height };
  }

  function homeNavPluginVerticalNeighbor(current, direction) {
    const items = homeNavPluginItems();
    if (!items.length || !items.includes(current)) return null;
    const origin = homeNavCenter(current);
    const rows = [];
    for (const item of items) {
      const point = homeNavCenter(item);
      let row = rows.find((candidate) => Math.abs(candidate.y - point.y) <= Math.max(candidate.height, point.h) * 0.55);
      if (!row) {
        row = { y: point.y, height: point.h, items: [] };
        rows.push(row);
      }
      row.items.push({ item, point });
      row.y = row.items.reduce((sum, entry) => sum + entry.point.y, 0) / row.items.length;
      row.height = Math.max(row.height, point.h);
    }
    rows.sort((a, b) => a.y - b.y);
    const currentRowIndex = rows.findIndex((row) => row.items.some((entry) => entry.item === current));
    const adjacentRow = rows[currentRowIndex + (direction > 0 ? 1 : -1)];
    if (!adjacentRow) return null;
    return adjacentRow.items
      .slice()
      .sort((a, b) => Math.abs(a.point.x - origin.x) - Math.abs(b.point.x - origin.x))[0]?.item || null;
  }

  function homeNavHorizontalNeighbor(items, current, direction) {
    const origin = homeNavCenter(current);
    const candidates = items
      .filter((item) => item !== current)
      .map((item) => ({ item, point: homeNavCenter(item) }))
      // Keep horizontal arrows within the same visual row. Vertical movement
      // between the home sections is handled by ArrowUp/ArrowDown.
      .filter(({ point }) => Math.abs(point.y - origin.y) <= Math.max(origin.h, point.h) * 0.7)
      .filter(({ point }) => direction < 0 ? point.x < origin.x - 1 : point.x > origin.x + 1)
      .sort((a, b) => {
        const ax = Math.abs(a.point.x - origin.x);
        const bx = Math.abs(b.point.x - origin.x);
        return ax - bx || Math.abs(a.point.y - origin.y) - Math.abs(b.point.y - origin.y);
      });
    return candidates[0]?.item || null;
  }

  function homeNavFocusHistory(preferredIndex = homeKeyboardNavState.lastHistoryIndex, returnElement = null, entryKey = null) {
    const items = homeNavHistoryItems();
    if (!items.length) return false;
    const index = Math.min(items.length - 1, Math.max(0, preferredIndex));
    const item = items[index];
    if (returnElement instanceof HTMLElement && homeNavVisible(returnElement)) {
      homeKeyboardNavState.historyReturnElement = returnElement;
      homeKeyboardNavState.historyEntryKey = entryKey;
    }
    homeKeyboardNavState.lastHistoryIndex = index;
    item.tabIndex = 0;
    item.focus({ preventScroll: true });
    // Some WebViews occasionally ignore focus({preventScroll:true}) during an
    // arrow-key dispatch. Retry synchronously with plain focus so navigation
    // cannot appear to stop at the cards.
    if (document.activeElement !== item) item.focus();
    item.classList.add('keyboard-focused');
    item.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    return document.activeElement === item;
  }

  function homeNavReturnFromHistory() {
    const exact = homeKeyboardNavState.historyReturnElement;
    homeKeyboardNavState.historyReturnElement = null;
    homeKeyboardNavState.historyEntryKey = null;
    if (exact instanceof HTMLElement && exact.isConnected && homeNavVisible(exact)) {
      return homeNavFocus(exact);
    }
    const section = homeKeyboardNavState.lastMainSection;
    return homeNavFocusSection(section);
  }

  closedHistoryList.addEventListener('focusin', (event) => {
    const item = event.target?.closest?.('.closed-history-item');
    if (item) item.classList.add('keyboard-focused');
  });
  closedHistoryList.addEventListener('focusout', (event) => {
    const item = event.target?.closest?.('.closed-history-item');
    if (item) item.classList.remove('keyboard-focused');
  });

  function homeNavSearchPopupConsumesArrow(target, key) {
    if (key !== 'ArrowDown' && key !== 'ArrowUp') return false;
    if (target === input) {
      return currentBooks.length > 0 && !results.classList.contains('hidden');
    }
    if (target === contentSearchInput) {
      if (!contentSearchHistoryPanel.classList.contains('hidden')) return true;
      if (!contentSettingsPanel.classList.contains('hidden')) return true;
      return !contentSearchResults.classList.contains('hidden') && contentSearchResults.children.length > 0;
    }
    return false;
  }

  function handleHomeKeyboardNavigation(event) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    if (document.querySelector('dialog[open]')) return;

    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    const historyItems = homeNavHistoryItems();
    const historyIndex = historyItems.indexOf(target);
    if (historyIndex >= 0) {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        const next = Math.min(historyItems.length - 1, Math.max(0, historyIndex + delta));
        homeKeyboardNavState.lastHistoryIndex = next;
        homeNavFocusHistory(next);
        return;
      }
      // Either horizontal arrow exits the history column and returns to the
      // exact control that entered it. This is intentionally symmetric.
      event.preventDefault();
      homeNavReturnFromHistory();
      return;
    }

    const isBookSearch = target === input;
    const isContentSearch = target === contentSearchInput;
    const pluginItems = homeNavPluginItems();
    const pluginIndex = pluginItems.indexOf(target);
    const cardItems = homeNavCardItems();
    const cardIndex = cardItems.indexOf(target);
    const isMainTarget = isBookSearch || isContentSearch || pluginIndex >= 0 || cardIndex >= 0;
    if (!isMainTarget) return;

    homeNavRecordMainFocus(target);

    if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && (isBookSearch || isContentSearch)) {
      if (homeNavSearchPopupConsumesArrow(target, event.key)) return;
      event.preventDefault();
      homeNavMoveVerticalFromMain(target, event.key === 'ArrowDown' ? 1 : -1);
      return;
    }

    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && (isBookSearch || isContentSearch)) {
      // Search rows are the horizontal gateway to the history column/list.
      // This is intentional even though the controls are text inputs: the
      // requested home-page navigation model gives horizontal arrows to
      // history and keeps Up/Down for the main vertical sequence.
      event.preventDefault();
      homeNavFocusHistory(homeKeyboardNavState.lastHistoryIndex, target, event.key);
      return;
    }

    if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && (pluginIndex >= 0 || cardIndex >= 0)) {
      event.preventDefault();
      if (pluginIndex >= 0) {
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        const rowNeighbor = homeNavPluginVerticalNeighbor(target, direction);
        if (rowNeighbor) homeNavFocus(rowNeighbor);
        else homeNavMoveVerticalFromMain(target, direction);
      } else if (cardIndex >= 0 && event.key === 'ArrowDown') {
        // History is visually below the cards in this layout, so Down from any
        // card (including +) goes to the last remembered history item.
        if (!homeNavFocusHistory(homeKeyboardNavState.lastHistoryIndex, target, event.key)) homeNavMoveVerticalFromMain(target, 1);
      } else {
        homeNavMoveVerticalFromMain(target, event.key === 'ArrowDown' ? 1 : -1);
      }
      return;
    }

    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && (pluginIndex >= 0 || cardIndex >= 0)) {
      event.preventDefault();
      const items = pluginIndex >= 0 ? pluginItems : cardItems;
      // Move horizontally inside the current row. When the requested arrow
      // points outside that row, history is the horizontal neighbor.
      // Returning from history uses lastMainSection/index, so the opposite
      // horizontal arrow returns to the exact plugin/card section and item.
      const direction = event.key === 'ArrowLeft' ? -1 : 1;
      const neighbor = homeNavHorizontalNeighbor(items, target, direction);
      if (neighbor) {
        homeNavFocus(neighbor);
      } else {
        homeNavRecordMainFocus(target);
        homeNavFocusHistory(homeKeyboardNavState.lastHistoryIndex, target, event.key);
      }
      return;
    }
  }

  document.addEventListener('keydown', handleHomeKeyboardNavigation, true);
  let activeContentResultIndex = -1;
  let activeCardBookResultIndex = -1;
  let activeContentScopeResultIndex = -1;
  let contentSearchHistory = [];
  let selectedContentMode = 'exact';
  let includePersonalReferenceBooks = true;
  let availableContentWordOptions = {
    exact: ['קידומות דקדוקיות', 'סיומות דקדוקיות', 'כתיב מלא/חסר', 'חלק ממילה', 'שגיאות כתיב'],
    advanced: ['קידומות דקדוקיות', 'סיומות דקדוקיות', 'קידומות', 'סיומות', 'כתיב מלא/חסר', 'חלק ממילה', 'שגיאות כתיב', 'קידומות ארמיות', 'סיומות ארמיות', 'התעלם מגרשיים', 'תרגום ארמי', 'ראשי תיבות', 'ניקוד', 'טעמים'],
    fuzzy: []
  };
  let contentSearchCapabilities = {
    modes: ['exact', 'advanced', 'fuzzy'],
    orders: ['relevance', 'catalogue', 'generation'],
    proximityScopes: ['wordDistance', 'sameParagraph', 'sameSection'],
    grouping: ['none', 'sameSection', 'identicalText'],
    wordMatchModes: ['all', 'anyWord', 'mostWords', 'atLeast'],
    eras: [], maxLimit: 500, maxResultWindow: 10000, fuzzyMaxDistance: 2, defaultLimit: 50
  };
  let contentOptionsByMode = { exact: {}, advanced: {} };
  let contentNegativeGlobalOptions = {};
  let contentPerQueryState = { positive: null, negative: null };
  let contentScope = { books: [], authors: [], categories: [], eras: [], baseBooksOnly: false, cardId: '' };
  let studyLinksInstalled = false;
  let studyLinksPluginInfo = null;
  let studyLinksImportRequestId = null;
  const MIN_STUDY_LINKS_BRIDGE_VERSION = '0.1.3';
  const CARD_OPEN_CONFIRM_ATTEMPTS = 40;
  const CARD_OPEN_CONFIRM_DELAY_MS = 100;
  const CARD_OPEN_HISTORY_LIMIT = 1000;
  const CARD_RESOLVE_BATCH_SIZE = 100;
  const CARD_MAX_BOOKS = 200;
  const CARD_MAX_POSITIONS_PER_BOOK = 50;
  const CARD_IDENTITY_TEXT_LIMIT = 2000;
  const CARD_OPEN_LOG_PREFIX = '[home-page][card-open]';
  let contentScopeSearchTimer = null;
  let contentScopeSearchSequence = 0;
  let contentSettingsSaveChain = Promise.resolve();
  let contentHistorySaveChain = Promise.resolve();
  let closedHistorySequence = 0;
  let lastClosedHistoryRefresh = 0;
  let openTabsSignature = null;
  let closedBooksMonitorTimer = null;
  let closedBooksMonitorGeneration = 0;
  let closedBooksMonitorRunning = false;
  let closedBooksMonitorEnabled = false;
  let closedBooksMonitorDelay = 1500;
  let closedHistoryRefreshPromise = null;
  let closedHistoryRefreshPending = null;
  let readerStatePromise = null;
  let readerStateRequestGeneration = -1;
  let closedHistoryRenderKey = '';
  let closedHistoryBooks = [];
  let closedHistoryVisibleLimit = 10;
  let pluginSuspended = false;
  let pluginListLoadSequence = 0;
  // Plugin shortcuts/icons are initialized once per home-page WebView lifetime.
  // Merely focusing/resuming the plugin must never rebuild the icon DOM: doing
  // so briefly exposes fallbacks and causes the visible icon flash.
  let pluginShortcutsInitializedThisInstance = false;
  let pluginShortcutsInitializationPromise = null;
  let pluginShortcutsInitializationGeneration = -1;

  function initializeInstalledPluginShortcutsOnce() {
    if (!runtimeBackgroundActive() || pluginShortcutsInitializedThisInstance) return Promise.resolve();
    if (pluginShortcutsInitializationPromise && pluginShortcutsInitializationGeneration === runtimeGeneration) {
      return pluginShortcutsInitializationPromise;
    }
    const generation = runtimeGeneration;
    const request = loadInstalledPluginShortcuts().then((loaded) => {
      if (generation === runtimeGeneration && loaded) pluginShortcutsInitializedThisInstance = true;
    }).catch((error) => {
      if (generation === runtimeGeneration && runtimeBackgroundActive()) console.warn('[home-page] Plugin initialization failed', error);
    });
    pluginShortcutsInitializationPromise = request;
    pluginShortcutsInitializationGeneration = generation;
    void request.finally(() => {
      if (pluginShortcutsInitializationPromise === request) pluginShortcutsInitializationPromise = null;
    });
    return request;
  }
  let grantedPermissions = new Set();
  let cardEditorBaselineSignature = null;
  let unsavedChangesState = false;
  let desiredUnsavedChangesState = false;
  let unsavedChangesRequest = null;
  let unsavedChangesRetryTimer = null;
  let unsavedChangesRetryAttempts = 0;
  let cardsLoadPromise = null;
  let pendingToolbarBook = null;
  let toolbarActionInProgress = false;
  let activeToolbarCardIndex = -1;
  const activeCardOpenIds = new Set();
  let pendingCardOpenResume = null;
  let cardsDataQuarantined = false;
  let cardBaseline = null;
  let cardLoadGeneration = 0;
  let cardTrash = [];

  const defaultContentSearchSettings = Object.freeze({
    mode: 'exact',
    wordMatchMode: 'all',
    wordMatchCount: 2,
    proximityScope: 'wordDistance',
    distance: 0,
    order: 'catalogue',
    grouping: 'none',
    negativeQuery: '',
    negativeProximityScope: 'wordDistance',
    negativeDistance: 0,
    negativeOptions: {},
    limit: 100,
    includeBookCounts: false,
    facets: '',
    anyOrder: false,
    regexEnabled: false,
    regexCaseSensitive: false,
    optionsByMode: { exact: {}, advanced: {} },
    scope: { books: [], authors: [], categories: [], eras: [], baseBooksOnly: false, cardId: '' }
  });


  const comboboxStates = new WeakMap();
  let comboboxOptionId = 0;

  function comboboxState(container, idPrefix = 'combobox-option') {
    let state = comboboxStates.get(container);
    if (!state) {
      state = { options: [], active: null, rebuild: true, observer: null, prefix: idPrefix, records: [] };
      // Drain records synchronously before keyboard handling, including changes
      // that occurred earlier in this same task. Text/ARIA writes are ignored.
      state.observer = new MutationObserver((records) => state.records.push(...records));
      state.observer.observe(container, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ['disabled', 'hidden', 'aria-hidden']
      });
      comboboxStates.set(container, state);
    }
    const initialize = (button) => {
      if (button.hasAttribute('data-combobox-action')) return;
      if (!button.id) button.id = `${state.prefix}-${++comboboxOptionId}`;
      if (button.getAttribute('role') !== 'option') button.setAttribute('role', 'option');
      if (!button.hasAttribute('aria-selected')) button.setAttribute('aria-selected', 'false');
    };
    const eligible = (button) => button.matches('button:not([data-combobox-action])') && !button.disabled &&
      !button.hidden && button.getAttribute('aria-hidden') !== 'true';
    const mutations = state.records.concat(state.observer.takeRecords());
    state.records = [];
    for (const record of mutations) {
      if (record.type === 'attributes') { state.rebuild = true; continue; }
      // Descendant text updates do not change the flat option list.
      if (record.target !== container) {
        if ([...record.addedNodes, ...record.removedNodes].some((node) =>
          node.nodeType === 1 && (node.matches?.('button') || node.querySelector?.('button')))) state.rebuild = true;
        continue;
      }
      if (record.removedNodes.length) state.rebuild = true;
      if (!state.rebuild) {
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (!node.matches('button')) { state.rebuild = true; break; }
          initialize(node);
          if (eligible(node)) state.options.push(node);
        }
      }
    }
    if (state.rebuild) {
      state.options = [...container.querySelectorAll('button')];
      for (const button of state.options) initialize(button);
      state.options = state.options.filter(eligible);
      state.rebuild = false;
    }
    return state;
  }

  function navigableOptionButtons(container) {
    return comboboxState(container).options;
  }

  function syncComboboxActiveOption(inputElement, container, activeIndex, idPrefix, existingState) {
    const state = existingState || comboboxState(container, idPrefix);
    const options = state.options;
    const normalizedIndex = options.length && activeIndex >= 0
      ? Math.min(activeIndex, options.length - 1) : -1;
    const active = normalizedIndex < 0 ? null : options[normalizedIndex];
    if (state.active !== active) {
      if (state.active) {
        state.active.setAttribute('aria-selected', 'false');
        state.active.classList.remove('keyboard-active');
      }
      if (active) {
        active.setAttribute('aria-selected', 'true');
        active.classList.add('keyboard-active');
        active.scrollIntoView({ block: 'nearest' });
      }
      state.active = active;
    }
    const expanded = String(options.length > 0 && !container.classList.contains('hidden'));
    if (inputElement.getAttribute('aria-expanded') !== expanded) inputElement.setAttribute('aria-expanded', expanded);
    if (active) {
      if (inputElement.getAttribute('aria-activedescendant') !== active.id) inputElement.setAttribute('aria-activedescendant', active.id);
    } else if (inputElement.hasAttribute('aria-activedescendant')) inputElement.removeAttribute('aria-activedescendant');
    return normalizedIndex;
  }

  function handleComboboxNavigation(event, inputElement, container, activeIndex, idPrefix) {
    if (event.isComposing) return { handled: false, index: activeIndex };
    const state = comboboxState(container, idPrefix);
    const options = state.options;
    if (!options.length) return { handled: false, index: -1 };
    let nextIndex = activeIndex;
    if (event.key === 'ArrowDown') nextIndex = activeIndex < 0 ? 0 : Math.min(options.length - 1, activeIndex + 1);
    else if (event.key === 'ArrowUp') nextIndex = activeIndex < 0 ? options.length - 1 : Math.max(0, activeIndex - 1);
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = options.length - 1;
    else if (event.key === 'Enter' && activeIndex >= 0 && options[activeIndex]) {
      event.preventDefault();
      options[activeIndex].click();
      return { handled: true, index: activeIndex };
    } else if (event.key === 'Escape' && activeIndex >= 0) nextIndex = -1;
    else return { handled: false, index: activeIndex };
    event.preventDefault();
    return { handled: true, index: syncComboboxActiveOption(inputElement, container, nextIndex, idPrefix, state) };
  }

  function contentInteger(value, fallback, min, max) {
    const parsed = String(value ?? '').trim() === '' ? fallback : Number(value);
    return Math.max(min, Math.min(max, Number.isFinite(parsed) ? Math.trunc(parsed) : fallback));
  }

  function readContentSettingsFromForm() {
    return {
      mode: selectedContentMode,
      wordMatchMode: contentSettingElements.wordMatchMode.value,
      wordMatchCount: contentInteger(contentSettingElements.wordMatchCount.value, 2, 1, 30),
      proximityScope: contentSettingElements.proximityScope.value,
      distance: contentInteger(contentSettingElements.distance.value, 0, 0, selectedContentMode === 'fuzzy' ? contentSearchCapabilities.fuzzyMaxDistance : 30),
      order: contentSettingElements.order.value,
      grouping: contentSettingElements.grouping.value,
      negativeQuery: contentSettingElements.negativeQuery.value.trim(),
      negativeProximityScope: contentSettingElements.negativeProximityScope.value || 'wordDistance',
      negativeDistance: contentInteger(contentSettingElements.negativeDistance.value, 0, 0, 30),
      negativeOptions: { ...contentNegativeGlobalOptions },
      limit: contentInteger(contentSettingElements.limit.value, 100, 1, Math.min(CONTENT_PAGE_MAX_ROWS, contentSearchCapabilities.maxLimit)),
      includeBookCounts: contentSettingElements.includeBookCounts.checked === true,
      facets: String(contentSettingElements.facets.value || '').trim(),
      anyOrder: contentAnyOrder.checked === true,
      regexEnabled: contentRegexEnabled.checked === true,
      regexCaseSensitive: contentRegexCaseSensitive.checked === true,
      optionsByMode: {
        ...contentOptionsByMode,
        ...(selectedContentMode === 'fuzzy' ? {} : { [selectedContentMode]: { ...(contentOptionsByMode[selectedContentMode] || {}) } })
      },
      scope: contentScope
    };
  }

  function readVisibleContentOptions() {
    if (contentWordOptions.dataset.mode !== selectedContentMode) return { ...(contentOptionsByMode[selectedContentMode] || {}) };
    return Object.fromEntries([...contentWordOptions.querySelectorAll('.content-option-chip')]
      .map((chip) => [chip.dataset.option, chip.getAttribute('aria-pressed') === 'true']));
  }

  function setContentRowState(element, { visible = true, enabled = true } = {}) {
    element.classList.toggle('is-unavailable', !visible);
    element.classList.toggle('is-disabled', visible && !enabled);
    element.querySelectorAll('input, select, button').forEach((control) => { control.disabled = !enabled; });
  }

  function renderContentWordOptions(selected = {}) {
    contentWordOptions.dataset.mode = selectedContentMode;
    contentWordOptions.replaceChildren();
    for (const option of availableContentWordOptions[selectedContentMode] || []) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'content-option-chip';
      chip.dataset.option = option;
      chip.textContent = option;
      chip.setAttribute('aria-pressed', String(selected[option] === true));
      chip.addEventListener('click', () => {
        chip.setAttribute('aria-pressed', String(chip.getAttribute('aria-pressed') !== 'true'));
        contentOptionsByMode[selectedContentMode] = readVisibleContentOptions();
        if (selectedContentMode === 'advanced') {
          expertRenderedPositive = null;
          updateContentSettingsAvailability();
        }
        void saveContentSearchSettings();
      });
      contentWordOptions.append(chip);
    }
  }


  function normalizeSearchQuotes(text) {
    return String(text || '').normalize('NFKC')
      .replace(/[״“”]/gu, '"').replace(/[׳‘’]/gu, "'")
      .replace(/([\p{L}\p{N}])''(?=[\p{L}\p{N}])/gu, '$1"');
  }

  function splitSearchWords(query) {
    // Marks stay attached to their letter. Splitting on niqqud would shift
    // the SDK indices of every alternative and manual gap after it.
    return normalizeSearchQuotes(query).match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:["'][\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*(?:')?/gu) || [];
  }

  function makePerWordKey(word, index) { return `${word}_${index}`; }

  function freshPerQuerySide(query) {
    const words = splitSearchWords(query);
    return { query: String(query || '').trim(), words, wordOptions: {}, alternativeWords: {}, customSpacing: {} };
  }

  function ensurePerQueryState() {
    const update = (previous, query) => {
      const words = splitSearchWords(query);
      if (previous && previous.words.length === words.length && previous.words.every((word, index) => word === words[index])) {
        // Whitespace/quote normalization alone does not change the word editor
        // or discard its alternatives, spacing, focus and per-word settings.
        previous.query = query;
        return previous;
      }
      const next = freshPerQuerySide(query);
      if (!previous || !words.length) return next;
      // Keep the unchanged prefix and suffix anchored, including repeated
      // words. Keep a gap only while its two endpoints remain neighbours.
      let prefix = 0, suffix = 0;
      const old = previous.words;
      while (prefix < Math.min(words.length, old.length) && words[prefix] === old[prefix]) prefix++;
      while (suffix < Math.min(words.length, old.length) - prefix &&
          words[words.length - suffix - 1] === old[old.length - suffix - 1]) suffix++;
      let last = -2;
      words.forEach((word, i) => {
        const from = i < prefix ? i : i >= words.length - suffix ? i + old.length - words.length : -1;
        if (from < 0) { last = -2; return; }
        const flags = previous.wordOptions[makePerWordKey(word, from)];
        if (flags) next.wordOptions[makePerWordKey(word, i)] = { ...flags };
        if (previous.alternativeWords[from]) next.alternativeWords[i] = [...previous.alternativeWords[from]];
        const spacing = previous.customSpacing[last + '-' + from];
        if (from === last + 1 && spacing != null) next.customSpacing[(i - 1) + '-' + i] = spacing;
        last = from;
      });
      return next;
    };
    contentPerQueryState.positive = update(contentPerQueryState.positive, contentSearchInput.value.trim());
    contentPerQueryState.negative = update(contentPerQueryState.negative, contentSettingElements.negativeQuery.value.trim());
    return contentPerQueryState;
  }

  function legalWordOverrides(value) {
    return Object.fromEntries(Object.entries(value || {}).filter(([key, enabled]) => typeof enabled === 'boolean' && availableContentWordOptions.advanced.includes(key)));
  }

  function renderOptionChips(container, selected, onChange) {
    container.replaceChildren();
    for (const option of availableContentWordOptions.advanced || []) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'content-option-chip';
      chip.textContent = option;
      chip.setAttribute('aria-pressed', String(selected?.[option] === true));
      chip.addEventListener('click', () => {
        const value = chip.getAttribute('aria-pressed') !== 'true';
        chip.setAttribute('aria-pressed', String(value));
        onChange(option, value);
      });
      container.append(chip);
    }
  }

  function renderPerWordEditor(container, side, isNegative = false) {
    container.replaceChildren();
    if (!side.words.length) {
      const empty = document.createElement('p');
      empty.className = 'content-setting-help';
      empty.textContent = isNegative ? 'הקלד מילים מוחרגות כדי להגדיר אותן בנפרד.' : 'הקלד שאילתה כדי להגדיר כל מילה בנפרד.';
      container.append(empty);
      return;
    }
    side.words.forEach((word, index) => {
      const key = makePerWordKey(word, index);
      const card = document.createElement('div');
      card.className = 'content-word-card';
      const title = document.createElement('div');
      title.className = 'content-word-card-title';
      title.textContent = `${index + 1}. ${word}`;
      const alternatives = document.createElement('label');
      alternatives.textContent = 'מילים חלופיות';
      const altInput = document.createElement('input');
      altInput.type = 'text';
      altInput.placeholder = 'הפרד בפסיקים';
      altInput.value = (side.alternativeWords[index] || []).join(', ');
      const updateAlternatives = () => {
        const values = [...new Set(altInput.value.split(/[,;،]/u).map((value) => value.trim()).filter(Boolean))].slice(0, 50);
        if (values.length) side.alternativeWords[index] = values;
        else delete side.alternativeWords[index];
      };
      altInput.addEventListener('input', updateAlternatives);
      altInput.addEventListener('change', updateAlternatives);
      alternatives.append(altInput);
      const optionsWrap = document.createElement('div');
      optionsWrap.className = 'content-word-options';
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'search-inherit';
      reset.textContent = t('לפי ההגדרות הכלליות');
      const globals = () => isNegative ? contentNegativeGlobalOptions : contentOptionsByMode.advanced;
      const refresh = () => {
        const custom = side.wordOptions[key];
        reset.hidden = !custom;
        renderOptionChips(optionsWrap, custom || globals(), (option, value) => {
          // The SDK replaces the whole global map for an overridden word.
          // A negative flag can turn off the final inherited expansion.
          side.wordOptions[key] = { ...(side.wordOptions[key] || globals()), [option]: value };
          reset.hidden = false;
        });
      };
      reset.addEventListener('click', () => { delete side.wordOptions[key]; refresh(); });
      refresh();
      title.append(reset);
      card.append(title, alternatives, optionsWrap);
      if (index < side.words.length - 1) {
        const spacing = document.createElement('label');
        spacing.textContent = `מרווח ידני בין „${word}” ל„${side.words[index + 1]}”`;
        const spacingInput = document.createElement('input');
        spacingInput.type = 'number'; spacingInput.min = '0'; spacingInput.max = '30';
        spacingInput.value = side.customSpacing[`${index}-${index + 1}`] ?? '';
        spacingInput.placeholder = 'לפי המרווח הכללי';
        const updateGap = () => {
          const pair = `${index}-${index + 1}`;
          if (spacingInput.value === '') delete side.customSpacing[pair];
          else side.customSpacing[pair] = String(contentInteger(spacingInput.value, 0, 0, 30));
        };
        spacingInput.addEventListener('input', updateGap);
        spacingInput.addEventListener('change', updateGap);
        spacing.append(spacingInput);
        card.append(spacing);
      }
      container.append(card);
    });
  }

  let expertRenderedPositive = null;
  let expertRenderedNegative = null;
  let expertRenderedGlobalSignature = '';
  function renderExpertSearchEditors() {
    const state = ensurePerQueryState();
    if (contentSettingsPanel.classList.contains('hidden')) return;
    if (!contentPerWordFieldset.classList.contains('is-unavailable') && expertRenderedPositive !== state.positive) {
      renderPerWordEditor(contentPerWordOptions, state.positive, false);
      expertRenderedPositive = state.positive;
    }
    if (!contentNegativeFieldset.classList.contains('is-unavailable')) {
      const signature = JSON.stringify([availableContentWordOptions.advanced, contentNegativeGlobalOptions]);
      if (signature !== expertRenderedGlobalSignature) {
        renderOptionChips(contentNegativeOptions, contentNegativeGlobalOptions, (option, value) => {
          if (value) contentNegativeGlobalOptions[option] = true; else delete contentNegativeGlobalOptions[option];
          expertRenderedGlobalSignature = JSON.stringify([availableContentWordOptions.advanced, contentNegativeGlobalOptions]);
          expertRenderedNegative = null;
          updateContentSettingsAvailability();
          void saveContentSearchSettings();
        });
        expertRenderedGlobalSignature = signature;
      }
      if (expertRenderedNegative !== state.negative) {
        renderPerWordEditor(contentNegativePerWordOptions, state.negative, true);
        expertRenderedNegative = state.negative;
      }
    }
  }

  function populateSelectFromCapabilities(select, values, labels, fallback) {
    const current = select.value;
    select.replaceChildren();
    for (const value of values || []) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = labels[value] || value;
      select.append(option);
    }
    select.value = (values || []).includes(current) ? current : ((values || []).includes(fallback) ? fallback : (values || [])[0] || '');
  }
  function updateContentSettingsAvailability(options) {
    const advanced = selectedContentMode === 'advanced';
    const fuzzy = selectedContentMode === 'fuzzy';
    const allWords = contentSettingElements.wordMatchMode.value === 'all';
    const wordDistance = contentSettingElements.proximityScope.value === 'wordDistance';
    setContentRowState(contentWordMatchRow, { visible: advanced });
    setContentRowState(contentWordCountRow, { visible: advanced && contentSettingElements.wordMatchMode.value === 'atLeast' });
    setContentRowState(contentProximityRow, { visible: advanced, enabled: allWords });
    setContentRowState(contentDistanceRow, { visible: true, enabled: fuzzy || !advanced || (allWords && wordDistance) });
    setContentRowState(contentNegativeRow, { visible: advanced });
    setContentRowState(contentWordOptionsFieldset, { visible: !fuzzy });
    const positiveWordCount = splitSearchWords(contentSearchInput.value).length;
    setContentRowState(contentPerWordFieldset, { visible: advanced && positiveWordCount > 0 });
    setContentRowState(contentNegativeFieldset, { visible: advanced && Boolean(contentSettingElements.negativeQuery.value.trim()) });
    setContentRowState(contentEngineFieldset, { visible: true });
    contentDistanceLabel.textContent = fuzzy ? 'מרחק חיפוש מקורב' : 'מרווח בין מילים';
    const fuzzyMax = Math.max(0, Number(contentSearchCapabilities.fuzzyMaxDistance) || 2);
    contentSettingElements.distance.max = fuzzy ? String(fuzzyMax) : '30';
    if (fuzzy && Number(contentSettingElements.distance.value) > fuzzyMax) contentSettingElements.distance.value = String(fuzzyMax);
    contentSettingElements.limit.max = String(Math.min(CONTENT_PAGE_MAX_ROWS, Math.max(1, Number(contentSearchCapabilities.maxLimit) || 500)));
    contentNegativeDistanceLabel.textContent = contentSettingElements.negativeProximityScope.value === 'wordDistance' ? 'מרווח בשלילה' : 'מרחק בשלילה';
    contentModeHelp.textContent = fuzzy
      ? 'אותו מצב מקורב של אוצריא. אינו מקבל אפשרויות מילה או פרמטרים מתקדמים.'
      : advanced
        ? 'אותו מצב מתקדם של אוצריא: התאמת מילים, קרבה, חלופות, הגדרות פר־מילה, מרווחים ושלילה מתקדמת.'
        : 'אותו מצב מדויק של אוצריא, כולל אפשרויות המילה שמנוע אוצריא מתיר במצב זה.';
    contentModeButtons.forEach((button) => {
      const supported = contentSearchCapabilities.modes.includes(button.dataset.mode);
      button.hidden = !supported;
      button.disabled = !supported;
      button.setAttribute('aria-pressed', String(button.dataset.mode === selectedContentMode));
    });
    if (options) contentOptionsByMode[selectedContentMode] = { ...options };
    if (!contentSettingsPanel.classList.contains('hidden') && !fuzzy) {
      const selected = contentOptionsByMode[selectedContentMode] || {};
      const signature = JSON.stringify([selectedContentMode, availableContentWordOptions[selectedContentMode], selected]);
      if (contentWordOptions.dataset.signature !== signature) {
        renderContentWordOptions(selected);
        contentWordOptions.dataset.signature = signature;
      }
    }
    if (advanced) {
      renderExpertSearchEditors();
      for (const gap of contentPerWordOptions.querySelectorAll('input[type="number"]')) gap.disabled = !allWords || !wordDistance;
      for (const gap of contentNegativePerWordOptions.querySelectorAll('input[type="number"]')) {
        gap.disabled = contentSettingElements.negativeProximityScope.value !== 'wordDistance';
      }
    }
  }

  function contentScopeBookKey(book) {
    const uid = String(book?.bookUid || '').trim();
    const id = numericBookId(book?.id);
    const suffix = `:${book?.type || ''}:${book?.source || ''}`;
    if (uid) return `uid:${uid}`;
    if (id !== null) return `id:${id}${suffix}`;
    if (book?.external) return `ext:${JSON.stringify(book.external)}`;
    return `book:${book?.bookId || ''}${suffix}`;
  }

  function normalizeContentScope(scope) {
    const uniqueStrings = (values) => [...new Set((Array.isArray(values) ? values : [])
      .map((value) => String(value).trim()).filter(Boolean))].slice(0, 100);
    const seenBooks = new Set();
    const books = (Array.isArray(scope?.books) ? scope.books : []).filter((book) => {
      if (!book || (!book.bookUid && numericBookId(book.id) === null && !book.bookId && !book.external)) return false;
      const identity = contentScopeBookKey(book);
      if (seenBooks.has(identity)) return false;
      seenBooks.add(identity);
      return true;
    }).slice(0, 100);
    return {
      books,
      authors: uniqueStrings(scope?.authors),
      categories: uniqueStrings(scope?.categories),
      eras: uniqueStrings(scope?.eras),
      baseBooksOnly: scope?.baseBooksOnly === true,
      cardId: String(scope?.cardId || '').trim().slice(0, 2000)
    };
  }

  function addUniqueScopeValue(key, value) {
    contentSettingsChangedFields.add('scope');
    if (key === 'books') {
      const identity = contentScopeBookKey(value);
      if (!contentScope.books.some((book) => contentScopeBookKey(book) === identity)) {
        if (contentScope.books.length >= 100) { contentSearchStatus.textContent = t('ניתן לבחור עד 100 ספרים בסינון ידני.'); return; }
        contentScope.books.push(value);
        contentScope.cardId = '';
      }
    } else if (!contentScope[key].includes(value)) {
      if (contentScope[key].length >= 100) { contentSearchStatus.textContent = t('ניתן לבחור עד 100 ערכים בכל סוג סינון.'); return; }
      contentScope[key].push(value);
    }
    renderContentScope();
    void saveContentSearchSettings();
  }

  function scopedCard() {
    const id = String(contentScope.cardId || '').trim();
    return id ? cards.find((card) => String(card.id) === id) || null : null;
  }

  function duplicateNames(items) {
    const used = new Set(), duplicates = new Set();
    for (const item of items) {
      if (used.has(item.name)) duplicates.add(item.name);
      used.add(item.name);
    }
    return duplicates;
  }

  function renderContentScopeCardOptions() {
    const duplicates = duplicateNames(cards);
    const selected = String(contentScope.cardId || '');
    contentScopeCard.replaceChildren();
    const none = document.createElement('option');
    none.value = '';
    none.textContent = 'ללא סינון לפי כרטיס';
    contentScopeCard.append(none);
    for (const card of cards) {
      const option = document.createElement('option');
      option.value = String(card.id);
      const suffix = card.hiddenFromHome ? ` ${window.HomeI18n?.t('(מוסתר מדף הבית)') || '(מוסתר מדף הבית)'}` : '';
      option.dataset.i18nSkip = '';
      option.textContent = card.books.length ? `${duplicates.has(card.name) ? cardDetail(card) : card.name}${suffix}` : `${card.name}${suffix} ${window.HomeI18n?.t('(ללא ספרים)') || '(ללא ספרים)'}`;
      option.disabled = !card.books.length;
      contentScopeCard.append(option);
    }
    if (selected && cards.some((card) => String(card.id) === selected && card.books.length)) {
      contentScopeCard.value = selected;
    } else if (selected) {
      // Storage for cards and search preferences is loaded independently.
      // Never silently widen a saved card scope while cards are still loading,
      // or after deletion / a failed load. The user can explicitly clear it.
      const unavailable = document.createElement('option');
      unavailable.value = selected;
      unavailable.textContent = t('הכרטיס שנבחר עדיין אינו זמין');
      unavailable.disabled = true;
      contentScopeCard.append(unavailable);
      contentScopeCard.value = selected;
    } else {
      contentScopeCard.value = '';
    }
  }

  function renderContentScope() {
    contentScopeChips.replaceChildren();
    renderContentScopeCardOptions();
    const selectedCard = scopedCard();
    const chips = [
      ...(contentScope.cardId ? [{ label: selectedCard ? `כרטיס: ${selectedCard.name}` : t('הכרטיס שנבחר עדיין אינו זמין'), remove: () => { contentScope.cardId = ''; } }] : []),
      ...contentScope.books.map((book, index) => ({ label: book.title || book.bookId, remove: () => contentScope.books.splice(index, 1) })),
      ...contentScope.authors.map((author, index) => ({ label: `מחבר: ${author}`, remove: () => contentScope.authors.splice(index, 1) })),
      ...contentScope.categories.map((category, index) => ({ label: category, remove: () => contentScope.categories.splice(index, 1) })),
      ...contentScope.eras.map((era, index) => ({ label: `תקופה: ${era}`, remove: () => contentScope.eras.splice(index, 1) })),
      ...(contentScope.baseBooksOnly ? [{ label: 'ספרי יסוד', remove: () => { contentScope.baseBooksOnly = false; } }] : [])
    ];
    for (const chipData of chips) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'content-scope-chip';
      chip.textContent = `${chipData.label} ×`;
      chip.addEventListener('click', () => { contentSettingsChangedFields.add('scope'); chipData.remove(); clearContentSearch(true); renderContentScope(); void saveContentSearchSettings(); });
      contentScopeChips.append(chip);
    }
    // "כל התקופות" is the empty era value, therefore it is explicitly no filter.
    const suffix = chips.length ? t('סינון פעיל') + ' (' + chips.length + ')' : t('ללא סינון');
    contentScopeLabel.textContent = selectedCard ? selectedCard.name + ' · ' + suffix : suffix;
    const descriptions = chips.map(chip => t(chip.label));
    if (contentSettingElements.facets.value.trim()) descriptions.push(contentSettingElements.facets.value.trim());
    contentSettingsButton.dataset.tooltip = [t('הגדרות חיפוש'), ...descriptions].join(' · ');
    contentSettingsButton.setAttribute('aria-label', contentSettingsButton.dataset.tooltip);
    contentSettingsButton.classList.toggle('has-scope', descriptions.length > 0);
    contentScopeBase.checked = contentScope.baseBooksOnly;
    // No selected eras means all eras. When one or more era chips exist, keep
    // a neutral placeholder selected so choosing "כל התקופות" fires change
    // and can explicitly clear only the era dimension.
    if (contentScopeEra.querySelector('option[value="__all__"]')) {
      contentScopeEra.value = contentScope.eras.length ? '__choose__' : '__all__';
    }
  }

  function scopeResultButton(label, detail, action) {
    const button = document.createElement('button');
    const title = document.createElement('span');
    const subtitle = document.createElement('small');
    button.type = 'button';
    button.className = 'content-scope-result';
    title.textContent = label;
    if (typeof action === 'function') title.dataset.i18nSkip = '';
    subtitle.textContent = detail;
    button.append(title, subtitle);
    if (typeof action === 'function') button.addEventListener('click', action);
    else button.disabled = true;
    return button;
  }

  async function searchContentScope() {
    const query = contentScopeSearch.value.trim();
    const sequence = ++contentScopeSearchSequence;
    contentScopeResults.replaceChildren();
    activeContentScopeResultIndex = -1;
    contentScopeSearch.setAttribute('aria-expanded', 'false');
    contentScopeSearch.removeAttribute('aria-activedescendant');
    if (query.length < 2) return;
    try {
      const found = normalizeBooks(unwrapHostResponse(await window.Otzaria.call('library.findBooks', { query, limit: 12 })));
      if (sequence !== contentScopeSearchSequence || pluginSuspended || document.visibilityState === 'hidden') return;
      const books = await enrichVisibleBooks(found, () => sequence === contentScopeSearchSequence && !pluginSuspended && document.visibilityState !== 'hidden', ['type', 'categoryPath', 'authors']);
      if (sequence !== contentScopeSearchSequence) return;
      const seenAuthors = new Set();
      const seenCategories = new Set();
      for (const book of books) {
        const identity = { title: book.title, bookId: book.bookId, bookUid: book.bookUid, type: book.type, source: book.source, external: book.external };
        const id = numericBookId(book.id);
        if (id !== null) identity.id = id;
        contentScopeResults.append(scopeResultButton(book.title, 'ספר', () => addUniqueScopeValue('books', identity)));
        const authors = Array.isArray(book.authors) ? book.authors : [book.author];
        for (const author of authors.filter(Boolean)) {
          if (seenAuthors.has(author)) continue;
          seenAuthors.add(author);
          contentScopeResults.append(scopeResultButton(String(author), 'מחבר', () => addUniqueScopeValue('authors', String(author))));
        }
        if (book.categoryPath && !seenCategories.has(book.categoryPath)) {
          seenCategories.add(book.categoryPath);
          contentScopeResults.append(scopeResultButton(book.categoryPath, 'קטגוריה', () => addUniqueScopeValue('categories', book.categoryPath)));
        }
      }
      if (!contentScopeResults.children.length) {
        contentScopeResults.append(scopeResultButton('לא נמצאו ספרים או מחברים', '', null));
      }
      activeContentScopeResultIndex = syncComboboxActiveOption(
        contentScopeSearch,
        contentScopeResults,
        activeContentScopeResultIndex,
        'content-scope-option'
      );
    } catch (error) {
      if (sequence !== contentScopeSearchSequence) return;
      contentScopeResults.append(scopeResultButton('לא ניתן לטעון את הסינון', '', null));
      activeContentScopeResultIndex = syncComboboxActiveOption(
        contentScopeSearch,
        contentScopeResults,
        -1,
        'content-scope-option'
      );
    }
  }

  function applyContentSettingsToForm(settings) {
    const merged = { ...defaultContentSearchSettings, ...(settings || {}) };
    selectedContentMode = contentSearchCapabilities.modes.includes(merged.mode) ? merged.mode : (contentSearchCapabilities.modes[0] || 'exact');
    contentOptionsByMode = {
      exact: { ...(merged.optionsByMode?.exact || (merged.mode === 'exact' ? merged.options : {}) || {}) },
      advanced: { ...(merged.optionsByMode?.advanced || (merged.mode === 'advanced' ? merged.options : {}) || {}) }
    };
    contentNegativeGlobalOptions = { ...(merged.negativeOptions || {}) };
    expertRenderedPositive = expertRenderedNegative = null;
    contentScope = normalizeContentScope(merged.scope);
    merged.wordMatchMode = contentSearchCapabilities.wordMatchModes.includes(merged.wordMatchMode) ? merged.wordMatchMode : (contentSearchCapabilities.wordMatchModes[0] || 'all');
    merged.proximityScope = contentSearchCapabilities.proximityScopes.includes(merged.proximityScope) ? merged.proximityScope : (contentSearchCapabilities.proximityScopes[0] || 'wordDistance');
    merged.negativeProximityScope = contentSearchCapabilities.proximityScopes.includes(merged.negativeProximityScope) ? merged.negativeProximityScope : (contentSearchCapabilities.proximityScopes[0] || 'wordDistance');
    merged.order = contentSearchCapabilities.orders.includes(merged.order) ? merged.order : (contentSearchCapabilities.orders[0] || 'relevance');
    merged.grouping = contentSearchCapabilities.grouping.includes(merged.grouping) ? merged.grouping : (contentSearchCapabilities.grouping[0] || 'none');
    merged.wordMatchCount = contentInteger(merged.wordMatchCount, 2, 1, 30);
    merged.distance = contentInteger(merged.distance, 0, 0, selectedContentMode === 'fuzzy' ? contentSearchCapabilities.fuzzyMaxDistance : 30);
    merged.negativeDistance = contentInteger(merged.negativeDistance, 0, 0, 30);
    merged.limit = contentInteger(merged.limit, 100, 1, Math.min(CONTENT_PAGE_MAX_ROWS, contentSearchCapabilities.maxLimit));
    contentSettingElements.wordMatchMode.value = merged.wordMatchMode;
    contentSettingElements.wordMatchCount.value = String(merged.wordMatchCount);
    contentSettingElements.proximityScope.value = merged.proximityScope;
    contentSettingElements.distance.value = String(merged.distance);
    contentSettingElements.order.value = merged.order;
    contentSettingElements.grouping.value = merged.grouping;
    contentSettingElements.negativeQuery.value = String(merged.negativeQuery || '');
    contentSettingElements.negativeProximityScope.value = merged.negativeProximityScope;
    contentSettingElements.negativeDistance.value = String(merged.negativeDistance);
    contentSettingElements.limit.value = String(merged.limit);
    contentSettingElements.facets.value = String(merged.facets || '');
    contentSettingElements.includeBookCounts.checked = merged.includeBookCounts === true;
    contentRegexEnabled.checked = merged.regexEnabled === true;
    contentAnyOrder.checked = merged.anyOrder === true && !contentRegexEnabled.checked;
    contentRegexCaseSensitive.checked = merged.regexCaseSensitive === true;
    contentRegexOptions.classList.toggle('hidden', !contentRegexEnabled.checked);
    contentAnyOrder.disabled = contentRegexEnabled.checked;
    updateContentSettingsAvailability(contentOptionsByMode[selectedContentMode] || {});
    renderContentScope();
  }

  async function loadContentSearchOptions() {
    try {
      const response = unwrapHostResponse(await window.Otzaria.call('search.getOptions', {})) || {};
      contentSearchCapabilities = {
        ...contentSearchCapabilities,
        ...response,
        modes: Array.isArray(response.modes) && response.modes.length ? response.modes : contentSearchCapabilities.modes,
        orders: Array.isArray(response.orders) && response.orders.length ? response.orders : contentSearchCapabilities.orders,
        proximityScopes: Array.isArray(response.proximityScopes) && response.proximityScopes.length ? response.proximityScopes : contentSearchCapabilities.proximityScopes,
        grouping: Array.isArray(response.grouping) && response.grouping.length ? response.grouping : contentSearchCapabilities.grouping,
        wordMatchModes: Array.isArray(response.wordMatchModes) && response.wordMatchModes.length ? response.wordMatchModes : contentSearchCapabilities.wordMatchModes,
        maxLimit: Math.max(1, Number(response.maxLimit) || 500),
        maxResultWindow: Math.max(1, Number(response.maxResultWindow) || 10000),
        fuzzyMaxDistance: Math.max(0, Number(response.fuzzyMaxDistance) || 2),
        defaultLimit: Math.max(1, Number(response.defaultLimit) || 50)
      };
      if (response.wordOptions) {
        availableContentWordOptions = {
          exact: [...new Set(response.wordOptions.exact || [])],
          advanced: [...new Set([...(response.wordOptions.advanced || []), ...(response.wordOptions.vocalized || [])])],
          fuzzy: []
        };
      }
      populateSelectFromCapabilities(contentSettingElements.order, contentSearchCapabilities.orders, {
        relevance: 'רלוונטיות', catalogue: 'סדר הספרייה', generation: 'סדר הדורות'
      }, 'relevance');
      populateSelectFromCapabilities(contentSettingElements.grouping, contentSearchCapabilities.grouping, {
        none: 'ללא', sameSection: 'לפי סעיף', identicalText: 'טקסט זהה'
      }, 'none');
      populateSelectFromCapabilities(contentSettingElements.proximityScope, contentSearchCapabilities.proximityScopes, {
        wordDistance: 'מרווח בין מילים', sameParagraph: 'באותה פסקה', sameSection: 'תחת אותה כותרת'
      }, 'wordDistance');
      populateSelectFromCapabilities(contentSettingElements.negativeProximityScope, contentSearchCapabilities.proximityScopes, {
        wordDistance: 'מרווח בין מילים', sameParagraph: 'באותה פסקה', sameSection: 'תחת אותה כותרת'
      }, 'wordDistance');
      populateSelectFromCapabilities(contentSettingElements.wordMatchMode, contentSearchCapabilities.wordMatchModes, {
        all: 'כל המילים', anyWord: 'מילה אחת לפחות', mostWords: 'רוב המילים', atLeast: 'לפחות מספר מילים'
      }, 'all');
      contentScopeEra.replaceChildren();
      const chooseEra = document.createElement('option');
      chooseEra.value = '__choose__';
      chooseEra.textContent = 'בחר תקופה נוספת…';
      chooseEra.hidden = true;
      contentScopeEra.append(chooseEra);
      const allEras = document.createElement('option');
      allEras.value = '__all__';
      allEras.textContent = 'כל התקופות (ללא סינון)';
      contentScopeEra.append(allEras);
      for (const era of response.eras || []) {
        const option = document.createElement('option');
        option.value = era;
        option.textContent = era;
        contentScopeEra.append(option);
      }
      contentScopeEra.value = contentScope.eras.length ? '__choose__' : '__all__';
    } catch (error) {
      console.warn('[home-page] Search options could not be loaded; compatibility defaults are used', error);
      populateSelectFromCapabilities(contentSettingElements.negativeProximityScope, contentSearchCapabilities.proximityScopes, {
        wordDistance: 'מרווח בין מילים', sameParagraph: 'באותה פסקה', sameSection: 'תחת אותה כותרת'
      }, 'wordDistance');
    }
  }

  function ensureContentSearchReady() {
    if (contentSettingsReadyPromise) return contentSettingsReadyPromise;
    contentSettingsInitialForm = cloneData(readContentSettingsFromForm());
    // Neither the title finder nor cards/history wait for this lazy branch.
    contentSettingsReadyPromise = Promise.all([
      loadContentSearchOptions(),
      window.Otzaria.call('storage.get', { key: CONTENT_SEARCH_SETTINGS_KEY })
        .then(unwrapHostResponse).catch(() => null)
    ]).then(([, saved]) => {
      const current = readContentSettingsFromForm();
      const merged = { ...defaultContentSearchSettings, ...(saved && typeof saved === 'object' ? saved : {}) };
      for (const field of contentSettingsChangedFields) merged[field] = current[field];
      applyContentSettingsToForm(merged);
      contentSettingsLoaded = true;
      contentSearchOptionsReady = true;
      if (contentSettingsRevision) void saveContentSearchSettings();
    });
    return contentSettingsReadyPromise;
  }

  function loadContentSearchSettings() { return ensureContentSearchReady(); }

  const contentStorageWriters = new Map();
  function queueLatestContentStorage(key, value) {
    let writer = contentStorageWriters.get(key);
    if (!writer) {
      writer = { pending: null, running: null, activeSignature: null, writtenSignature: null };
      contentStorageWriters.set(key, writer);
    }
    const signature = JSON.stringify(value);
    if (signature === (writer.pending?.signature ?? writer.activeSignature ?? writer.writtenSignature)) return writer.running || Promise.resolve();
    writer.pending = { signature, value: JSON.parse(signature) };
    const drain = () => {
      writer.running = (async () => {
        while (writer.pending) {
          const next = writer.pending;
          writer.pending = null;
          writer.activeSignature = next.signature;
          try {
            await window.Otzaria.call('storage.set', { key, value: next.value });
            writer.writtenSignature = next.signature;
          } catch (error) {
            // A failed write must not poison the later latest-state write.
            console.warn('[home-page] Search preferences could not be saved', error);
          } finally { writer.activeSignature = null; }
        }
      })().finally(() => {
        writer.running = null;
        // A caller may enqueue after the inner loop resolves but before this
        // finalizer runs. Keep its receipt attached to the next drain.
        if (writer.pending) return drain();
      });
      return writer.running;
    };
    if (!writer.running) drain();
    return writer.running;
  }

  // Presets are opt-in. Normal history remains a list of recent query strings.
  let savedSearchRevision = 0;
  let editingSavedSearches = false;

  async function readSavedSearches() {
    const data = unwrapHostResponse(await window.Otzaria.call('storage.get', { key: CONTENT_SAVED_KEY }));
    if (data == null) return [];
    if (data.version !== 1 || !Array.isArray(data.items)) throw new Error('Invalid saved searches');
    return data.items;
  }

  function savedSearchStatus(message) {
    searchUI('saved-status').textContent = t(message);
  }

  async function refreshSavedSearches() {
    const revision = ++savedSearchRevision;
    try {
      const items = await readSavedSearches();
      if (revision === savedSearchRevision) renderSavedSearches(items);
    } catch {
      if (revision === savedSearchRevision) savedSearchStatus('טעינת החיפושים השמורים נכשלה.');
    }
  }

  async function writeSavedSearch(change) {
    if (editingSavedSearches) return;
    editingSavedSearches = true;
    ++savedSearchRevision;
    savedSearchStatus('שומר שינויים…');
    const update = async () => {
      const items = await readSavedSearches();
      const next = change(items);
      if (!next) return;
      const data = { version: 1, items: next };
      if (next.length > 40 || new Blob([JSON.stringify(data)]).size > 240 * 1024) {
        savedSearchStatus('אין מספיק מקום לשמירה. אפשר למחוק חיפוש שמור ישן.');
        return;
      }
      const ok = unwrapHostResponse(await window.Otzaria.call('storage.set', { key: CONTENT_SAVED_KEY, value: data }));
      if (ok === false) throw new Error('Storage rejected');
      ++savedSearchRevision;
      renderSavedSearches(next);
      searchUI('save-name').value = '';
      notifyHomeTabs(CONTENT_SAVED_KEY);
    };
    try {
      if (window.isSecureContext && location.origin !== 'null' && navigator.locks) {
        await navigator.locks.request('book-home:saved-searches', update);
      } else await update();
    } catch {
      savedSearchStatus('השמירה נכשלה. נסה שוב.');
    } finally { editingSavedSearches = false; }
  }

  function saveSearchPreset(scopeOnly) {
    const query = contentSearchInput.value.trim();
    const name = searchUI('save-name').value.trim() || (scopeOnly ? '' : query.slice(0, 60));
    if (!scopeOnly && !query) return savedSearchStatus('יש להזין מילות חיפוש תחילה.');
    const settings = readContentSettingsFromForm();
    if (scopeOnly && !contentSearchHasScope(settings)) return savedSearchStatus('בחר ספרים או מסננים לשמירת היקף.');
    if (!name) { searchUI('save-name').focus(); return savedSearchStatus('נא להזין שם לשמירה.'); }
    const entry = scopeOnly
      ? { name, scopeOnly, scope: settings.scope, facets: settings.facets }
      : { name, scopeOnly, query, settings, words: ensurePerQueryState() };
    const snapshot = cloneData(entry);
    return writeSavedSearch((items) => {
      if (items.some((item) => item.name === name && item.scopeOnly === scopeOnly)) {
        savedSearchStatus('השם כבר קיים. בחר שם אחר.');
        return null;
      }
      return [snapshot, ...items];
    });
  }

  function applySearchPreset(item) {
    const saved = cloneData(item);
    if (saved.scopeOnly) {
      contentScope = normalizeContentScope(saved.scope);
      contentSettingElements.facets.value = saved.facets || '';
      renderContentScope();
    } else {
      contentSearchInput.value = saved.query;
      contentPerQueryState = saved.words;
      applyContentSettingsToForm(saved.settings);
    }
    contentSearchInput.dispatchEvent(new Event('input', { bubbles: true }));
    void saveContentSearchSettings();
    searchUI('saved').open = false;
    // Applying is deliberately separate from submitting, especially for Regex.
    contentSearchInput.focus();
  }

  function renderSavedSearches(items) {
    const list = searchUI('saved-list');
    list.replaceChildren();
    savedSearchStatus(items.length ? '' : 'אין עדיין חיפושים או היקפים שמורים.');
    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'content-history-row';
      const choose = document.createElement('button');
      choose.type = 'button';
      choose.className = 'content-history-query';
      choose.dataset.i18nSkip = '';
      choose.textContent = t(item.scopeOnly ? 'היקף' : 'חיפוש') + ' · ' + item.name;
      choose.dataset.tooltip = item.query || item.name;
      choose.addEventListener('click', () => applySearchPreset(item));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'content-history-delete';
      remove.textContent = '×';
      remove.setAttribute('aria-label', t('מחק מהשמורים') + ' ' + item.name);
      remove.addEventListener('click', () => {
        if (remove.dataset.confirm !== 'yes') {
          remove.dataset.confirm = 'yes';
          remove.textContent = '✓';
          remove.setAttribute('aria-label', t('אישור מחיקה'));
          savedSearchStatus('לחץ שוב לאישור מחיקה.');
          remove.addEventListener('blur', () => {
            remove.textContent = '×';
            remove.dataset.confirm = '';
            remove.setAttribute('aria-label', t('מחק מהשמורים') + ' ' + item.name);
            savedSearchStatus('');
          }, { once: true });
          return;
        }
        void writeSavedSearch((all) => all.filter((entry) => entry.name !== item.name || entry.scopeOnly !== item.scopeOnly));
      });
      row.append(choose, remove);
      list.append(row);
    }
  }

  searchUI('saved').addEventListener('toggle', () => {
    if (searchUI('saved').open) void refreshSavedSearches();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === CONTENT_SAVED_KEY + ':changed' && searchUI('saved').open) void refreshSavedSearches();
  });
  searchUI('save-name').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      void saveSearchPreset(false);
    }
  });
  searchUI('save-query').addEventListener('click', () => void saveSearchPreset(false));
  searchUI('save-scope').addEventListener('click', () => void saveSearchPreset(true));
  searchUI('apply-search').addEventListener('click', () => {
    closeContentSettingsFromKeyboard();
    void submitHomeContentSearch();
  });

  function normalizeContentSearchHistory(value) {
    const entries = Array.isArray(value?.queries) ? value.queries : Array.isArray(value) ? value : [];
    const seen = new Set();
    return entries.map((entry) => String(entry || '').replace(/\s+/g, ' ').trim())
      .filter((entry) => {
        const key = entry.toLocaleLowerCase('he');
        if (!entry || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, CONTENT_SEARCH_HISTORY_LIMIT);
  }

  function ensureContentSearchHistoryReady() {
    if (contentHistoryReadyPromise) return contentHistoryReadyPromise;
    const revision = contentHistoryRevision;
    contentHistoryReadyPromise = (async () => {
      try {
        const response = await window.Otzaria.call('storage.get', { key: CONTENT_SEARCH_HISTORY_KEY });
        const saved = normalizeContentSearchHistory(unwrapHostResponse(response));
        contentSearchHistory = revision === contentHistoryRevision ? saved : normalizeContentSearchHistory([...contentSearchHistory, ...saved]);
      } catch (error) {
        console.warn('[home-page] Content search history could not be loaded', error);
      }
      contentHistoryLoaded = true;
      renderContentSearchHistory();
    })();
    return contentHistoryReadyPromise;
  }

  function loadContentSearchHistory() { return ensureContentSearchHistoryReady(); }

  function saveContentSearchHistory() {
    contentHistoryRevision += 1;
    return queueLatestContentStorage(CONTENT_SEARCH_HISTORY_KEY, { schemaVersion: 1, queries: contentSearchHistory });
  }

  function closeContentSearchHistory() {
    contentSearchHistoryPanel.classList.add('hidden');
    contentSearchHistoryButton.setAttribute('aria-expanded', 'false');
  }

  function renderContentSearchHistory() {
    contentSearchHistoryPanel.replaceChildren();
    contentSearchHistoryButton.disabled = !contentSearchHistory.length;
    if (!contentSearchHistory.length) {
      closeContentSearchHistory();
      return;
    }
    const fragment = document.createDocumentFragment();
    contentSearchHistory.forEach((query, index) => {
      const row = document.createElement('div');
      const choose = document.createElement('button');
      const remove = document.createElement('button');
      row.className = 'content-history-row';
      choose.type = 'button';
      choose.className = 'content-history-query';
      choose.setAttribute('role', 'menuitem');
      choose.textContent = query;
      choose.addEventListener('click', () => {
        contentSearchInput.value = query;
        updateContentSettingsAvailability();
        contentSearchClearButton.classList.remove('hidden');
        closeContentSearchHistory();
        void submitHomeContentSearch();
      });
      remove.type = 'button';
      remove.className = 'content-history-delete';
      remove.setAttribute('aria-label', `מחק מההיסטוריה: ${query}`);
      remove.textContent = '×';
      remove.addEventListener('click', () => {
        contentSearchHistory.splice(index, 1);
        renderContentSearchHistory();
        void saveContentSearchHistory();
      });
      row.append(choose, remove);
      fragment.append(row);
    });
    contentSearchHistoryPanel.append(fragment);
  }

  function rememberContentSearch(query) {
    const normalized = String(query || '').replace(/\s+/g, ' ').trim();
    if (!normalized) return;
    const key = normalized.toLocaleLowerCase('he');
    contentSearchHistory = [
      normalized,
      ...contentSearchHistory.filter((entry) => entry.toLocaleLowerCase('he') !== key)
    ].slice(0, CONTENT_SEARCH_HISTORY_LIMIT);
    renderContentSearchHistory();
    void saveContentSearchHistory();
  }

  function clearContentSearch(preserveQuery = false) {
    void cancelActiveContentSearch();
    contentSearchOperation = null;
    contentHighlightPlans.clear();
    contentSearchEffectiveQuery = '';
    contentSearchBasePayload = null;
    if (preserveQuery !== true) contentSearchInput.value = '';
    contentSearchClearButton.classList.toggle('hidden', !contentSearchInput.value);
    contentSearchResults.replaceChildren();
    contentSearchResultKeys.clear();
    resetContentSearchMeta();
    contentSearchResults.classList.add('hidden');
    contentSearchResults.setAttribute('aria-busy', 'false');
    activeContentResultIndex = -1;
    syncComboboxActiveOption(contentSearchInput, contentSearchResults, -1, 'content-result-option');
    contentSearchStatus.textContent = '';
    if (preserveQuery !== true) contentSearchInput.focus();
  }

  function contentSearchHasScope(settings) {
    const scope = settings.scope || {};
    return Boolean(scope.cardId || scope.baseBooksOnly || scope.books?.length ||
      scope.authors?.length || scope.categories?.length || scope.eras?.length || settings.facets);
  }

  function saveContentSearchSettings() {
    contentSettingsRevision += 1;
    const current = readContentSettingsFromForm();
    if (!contentSettingsLoaded) {
      const initial = contentSettingsInitialForm || defaultContentSearchSettings;
      for (const field of Object.keys(current)) {
        if (JSON.stringify(current[field]) !== JSON.stringify(initial[field])) contentSettingsChangedFields.add(field);
      }
      return ensureContentSearchReady();
    }
    return queueLatestContentStorage(CONTENT_SEARCH_SETTINGS_KEY, current);
  }

  function contentSearchPayload(query, offset = 0, resolvedCard = contentSearchOperation?.cardScope) {
    const settings = readContentSettingsFromForm();
    const payload = {
      query,
      mode: settings.mode,
      order: settings.order,
      grouping: settings.grouping,
      limit: Math.min(CONTENT_PAGE_MAX_ROWS, contentSearchCapabilities.maxLimit, settings.limit),
      offset: Math.max(0, Math.trunc(Number(offset) || 0))
    };
    if (settings.includeBookCounts) payload.includeBookCounts = true;
    const facets = settings.facets.split(/\r?\n|,/).map((value) => value.trim()).filter(Boolean).slice(0, 100);
    if (facets.length) payload.facets = [...new Set(facets)];

    const legalOptions = availableContentWordOptions[settings.mode] || [];
    const selectedOptions = settings.optionsByMode?.[settings.mode] || {};
    const options = Object.fromEntries(Object.entries(selectedOptions).filter(([key, value]) => value && legalOptions.includes(key)));

    if (settings.mode === 'fuzzy') {
      payload.distance = Math.min(contentSearchCapabilities.fuzzyMaxDistance, settings.distance);
    } else if (settings.mode === 'exact') {
      payload.distance = settings.distance;
      if (Object.keys(options).length) payload.options = options;
    } else if (settings.mode === 'advanced') {
      payload.distance = Math.min(30, settings.distance);
      payload.wordMatchMode = settings.wordMatchMode;
      if (settings.wordMatchMode === 'all') payload.proximityScope = settings.proximityScope;
      if (settings.wordMatchMode === 'atLeast') payload.wordMatchCount = settings.wordMatchCount;
      if (Object.keys(options).length) payload.options = options;

      const state = ensurePerQueryState();
      if (state.positive.query === query) {
        const wordOptions = Object.fromEntries(Object.entries(state.positive.wordOptions).map(([key, value]) => [key, legalWordOverrides(value)]).filter(([, value]) => Object.keys(value).length));
        if (Object.keys(wordOptions).length) payload.wordOptions = wordOptions;
        if (Object.keys(state.positive.alternativeWords).length) payload.alternativeWords = cloneData(state.positive.alternativeWords);
        if (settings.wordMatchMode === 'all' && settings.proximityScope === 'wordDistance' && Object.keys(state.positive.customSpacing).length) payload.customSpacing = { ...state.positive.customSpacing };
      }

      if (settings.negativeQuery) {
        payload.negativeQuery = settings.negativeQuery;
        payload.negativeDistance = Math.min(30, settings.negativeDistance);
        payload.negativeProximityScope = settings.negativeProximityScope;
        const negativeOptions = Object.fromEntries(Object.entries(settings.negativeOptions || {}).filter(([key, value]) => value && (availableContentWordOptions.advanced || []).includes(key)));
        if (Object.keys(negativeOptions).length) payload.negativeOptions = negativeOptions;
        if (state.negative.query === settings.negativeQuery) {
          const negativeWordOptions = Object.fromEntries(Object.entries(state.negative.wordOptions).map(([key, value]) => [key, legalWordOverrides(value)]).filter(([, value]) => Object.keys(value).length));
          if (Object.keys(negativeWordOptions).length) payload.negativeWordOptions = negativeWordOptions;
          if (Object.keys(state.negative.alternativeWords).length) payload.negativeAlternativeWords = cloneData(state.negative.alternativeWords);
          if (settings.negativeProximityScope === 'wordDistance' && Object.keys(state.negative.customSpacing).length) payload.negativeCustomSpacing = { ...state.negative.customSpacing };
        }
      }
    }

    const cardScope = settings.scope.cardId
      ? (resolvedCard?.id === settings.scope.cardId ? resolvedCard : cards.find((card) => String(card.id) === String(settings.scope.cardId)))
      : null;
    if (settings.scope.cardId && !cardScope?.books?.length) {
      throw new Error(t('הכרטיס שנבחר אינו זמין לחיפוש. בחר כרטיס אחר או נקה את הסינון.'));
    }
    // A selected card is the complete book scope; do not silently OR it with
    // manual book chips left from an earlier scope.
    const scopeBooks = cardScope ? cardScope.books : settings.scope.books;
    if (scopeBooks.length) {
      const seenScopeBooks = new Set();
      payload.books = scopeBooks.map((book) => {
        // Search the whole book, using the strongest documented search.query identity.
        const id = numericBookId(book.id);
        let scoped;
        const uid = String(book.bookUid || '').trim();
        // Search only by real SDK identity, never substitute an unrelated
        // title for a UID or external-only reference.
        if (uid) scoped = { bookUid: uid };
        else if (id !== null) scoped = { id, ...(book.type ? { type: book.type } : {}), ...(book.source ? { source: book.source } : {}) };
        else if (book.bookId && !book.external) scoped = { bookId: String(book.bookId), ...(book.type ? { type: book.type } : {}), ...(book.source ? { source: book.source } : {}) };
        else return null;
        const key = JSON.stringify(scoped);
        if (seenScopeBooks.has(key)) return null;
        seenScopeBooks.add(key);
        return scoped;
      }).filter(Boolean);
      if (!payload.books.length) {
        throw new Error(t('בסינון שנבחר אין ספרים עם זהות תקפה לחיפוש. לא בוצע חיפוש בכל הספרייה.'));
      }
      // Mixing unsearchable identities with valid ones must be visible, not
      // silently widen the scope or select a same-title external book.
      if (scopeBooks.some((book) => !String(book.bookUid || '').trim() && numericBookId(book.id) === null && (!book.bookId || book.external))) {
        throw new Error(t('חלק מהספרים בסינון אינם נתמכים בחיפוש. הסר אותם מהסינון ונסה שוב.'));
      }
    }
    if (settings.scope.authors.length) payload.authors = settings.scope.authors;
    if (settings.scope.categories.length) payload.categories = settings.scope.categories;
    if (settings.scope.eras.length) payload.eras = settings.scope.eras;
    if (settings.scope.baseBooksOnly) payload.baseBooksOnly = true;
    return payload;
  }

  function nativeContentSearchHandoff(rawQuery, searchPayload, settings) {
    // reader.openSearchTab has a narrower contract than search.query. Sorting,
    // grouping, pagination and counts belong to the host tab's preferences.
    const allowed = new Set([
      'mode', 'distance', 'proximityScope', 'wordMatchMode', 'wordMatchCount', 'anyOrder',
      'options', 'wordOptions', 'negativeQuery', 'negativeOptions', 'negativeWordOptions',
      'alternativeWords', 'negativeAlternativeWords', 'customSpacing', 'negativeCustomSpacing',
      'facets', 'categories', 'books', 'authors', 'eras', 'baseBooksOnly'
    ]);
    const nativeSettings = Object.fromEntries(Object.entries(cloneData(searchPayload)).filter(([key]) => allowed.has(key)));
    const hasNegative = Boolean(searchPayload.negativeQuery);
    if (hasNegative && ((searchPayload.negativeDistance ?? 0) !== (searchPayload.distance ?? 0) ||
        (searchPayload.negativeProximityScope ?? 'wordDistance') !== (searchPayload.proximityScope ?? 'wordDistance'))) {
      throw new Error('טאב החיפוש של אוצריא אינו תומך במרחק או בהיקף קרבה נפרדים למילים המוחרגות. יש להשוות אותם להגדרות החיוביות לפני ההעברה.');
    }
    if (settings.anyOrder && !settings.regexEnabled) {
      if (settings.mode === 'fuzzy' || Object.keys(searchPayload.customSpacing || {}).length ||
          (searchPayload.proximityScope && searchPayload.proximityScope !== 'wordDistance') ||
          (searchPayload.wordMatchMode && searchPayload.wordMatchMode !== 'all')) {
        throw new Error('השילוב שנבחר לחיפוש בכל סדר אינו נתמך בטאב החיפוש של אוצריא.');
      }
      nativeSettings.anyOrder = true;
    }
    let nativeQuery = rawQuery;
    let autoSearch = true;
    if (settings.regexEnabled) {
      // The native engine recognizes /…/, not JavaScript /…/i. Its dialect,
      // anchors and case rules differ, so hand it off for explicit review.
      nativeQuery = `/${regexExpression(rawQuery)}/`;
      autoSearch = false;
      for (const key of Object.keys(nativeSettings)) {
        if (!['facets', 'categories', 'books', 'authors', 'eras', 'baseBooksOnly'].includes(key)) delete nativeSettings[key];
      }
      nativeSettings.mode = 'exact';
    }
    const modernKeys = new Set(['anyOrder', 'negativeQuery', 'negativeOptions', 'negativeWordOptions',
      'alternativeWords', 'negativeAlternativeWords', 'customSpacing', 'negativeCustomSpacing',
      'facets', 'categories', 'books', 'authors', 'eras', 'baseBooksOnly']);
    if (contentSearchHostVersion && comparePluginVersions(contentSearchHostVersion, '0.9.98.1') < 0 &&
        Object.keys(nativeSettings).some((key) => modernKeys.has(key))) {
      throw new Error('העברת היקף החיפוש והאפשרויות המתקדמות לטאב דורשת אוצריא 0.9.98.1 ומעלה.');
    }
    return { query: nativeQuery, autoSearch, settings: nativeSettings };
  }

  async function submitHomeContentSearch() {
    if (homeSettingsLoad) await homeSettingsLoad;
    if (!homeSettings.nativeSearch) return runContentSearch();
    if (!contentSearchInput.value.trim()) {
      contentSearchInput.focus();
      contentSearchStatus.textContent = t('יש להזין מילות חיפוש תחילה.');
      return;
    }
    return openNativeContentSearch();
  }

  async function openNativeContentSearch() {
    await ensureContentSearchReady();
    if (contentNativeSearchButton.disabled) return;
    const rawQuery = String(contentSearchInput.value || contentSearchEffectiveQuery || '').trim();
    if (!rawQuery) {
      contentSearchInput.focus();
      contentSearchStatus.textContent = t('יש להזין מילות חיפוש תחילה.');
      return;
    }
    contentNativeSearchButton.disabled = true;
    try {
      const sequence = contentSearchSequence;
      const input = contentSearchInput.value;
      const selected = contentScope.cardId;
      const cardScope = await refreshSelectedCardScopeIdentity();
      if (sequence !== contentSearchSequence || input !== contentSearchInput.value ||
          selected !== contentScope.cardId || (selected && !cardScope)) return;
      const settings = readContentSettingsFromForm();
      const params = contentSearchPayload(rawQuery, 0, cardScope);
      if (contentSearchOperation?.parentPage && contentSearchOperation.inputQuery === rawQuery) {
        params.books = contentSearchOperation.basePayload.books;
      }
      const payload = nativeContentSearchHandoff(rawQuery, params, settings);
      const response = await window.Otzaria.call('reader.openSearchTab', payload);
      if (unwrapHostResponse(response) === false) throw new Error('reader.openSearchTab returned false');
      void ensureContentSearchHistoryReady().then(() => rememberContentSearch(rawQuery));
      contentSearchStatus.textContent = settings.regexEnabled
        ? 'ביטוי Regex נפתח לעריכה באוצריא. בדוק את התחביר ואת הרגישות לאותיות לפני הפעלה; למנועים כללים שונים.'
        : 'החיפוש נפתח באוצריא עם ההיקף והאפשרויות הנתמכות. מיון וקיבוץ נקבעים בהגדרות אוצריא.';
      await closeHomeAfterNavigation();
    } catch (error) {
      contentSearchStatus.textContent = `${t('לא ניתן לפתוח את החיפוש המובנה של אוצריא.')} ${t(String(error?.message || error))}`;
      if (contentScope.cardId) {
        const fallback = document.createElement('button');
        fallback.type = 'button';
        fallback.className = 'search-action';
        fallback.textContent = t('חפש בדף הבית באותו סינון');
        fallback.addEventListener('click', () => void runContentSearch(), { once:true });
        contentSearchStatus.append(' ', fallback);
      }
      console.warn('[book-home] Native search handoff failed', error);
    } finally { contentNativeSearchButton.disabled = false; }
  }

  function emptyContentSearchMeta(payload = {}) {
    return {
      total: null, groupCount: null, truncated: false,
      limit: payload.limit || 0, offset: payload.offset || 0,
      facets: [], bookCounts: [], pageResultCount: 0, indexVersion: null
    };
  }

  searchUI('scan-more').addEventListener('click', continueRegexScan);

  function resetContentSearchMeta() {
    searchUI('scan-more').classList.add('hidden');
    contentSearchMeta = emptyContentSearchMeta();
    contentBookCountsVisibleLimit = 100;
    contentBookCountsPanel.classList.add('hidden');
    contentBookCountsPanel.open = false;
    searchUI('filter-counts').value = '';
    searchUI('action-feedback').textContent = '';
    if (searchUI('preview').open) searchUI('preview').close();
    searchUI('result-tools').classList.add('hidden');
    searchUI('stop').classList.add('hidden');
    searchUI('jump-wrap').classList.add('hidden');
    searchUI('jump-go').classList.add('hidden');
    contentBookCountsList.replaceChildren();
    contentSearchLoadMore.classList.add('hidden');
    contentSearchPrevious.classList.add('hidden');
    contentSearchPageStatus.textContent = '';
    contentSearchLoadMore.disabled = false;
    contentSearchLoadingMore = false;
  }

  function captureContentSearchChunkMeta(chunk, { target = contentSearchMeta } = {}) {
    if (!chunk || typeof chunk !== 'object') return;
    for (const name of ['total', 'groupCount', 'limit', 'offset']) {
      if (chunk[name] != null && Number.isFinite(Number(chunk[name]))) {
        target[name] = Math.max(name === 'limit' ? 1 : 0, Math.trunc(Number(chunk[name])));
      }
    }
    if (chunk.truncated === true) target.truncated = true;
    if (Array.isArray(chunk.facets)) target.facets = chunk.facets;
    if (Array.isArray(chunk.bookCounts)) target.bookCounts = chunk.bookCounts;
    if (chunk.indexVersion != null) target.indexVersion = String(chunk.indexVersion);
    if (Array.isArray(chunk.results)) target.pageResultCount += chunk.results.length;
  }

  function resultPageCount() {
    const op = contentSearchOperation;
    const total = op?.localResults?.length ?? contentSearchMeta.groupCount ?? contentSearchMeta.total;
    if (!op || !Number.isFinite(total)) return 0;
    return Math.ceil(Math.min(total, contentSearchCapabilities.maxResultWindow) / op.pageSize);
  }

  function updateResultTools() {
    const op = contentSearchOperation;
    const busy = contentSearchResults.getAttribute('aria-busy') === 'true';
    const canRead = Boolean(op?.pageResults.length && !busy);
    const scoped = Boolean(op?.parentPage);
    const pages = canRead && op.pageComplete ? resultPageCount() : 0;
    searchUI('stop').classList.toggle('hidden', !busy);
    searchUI('result-tools').classList.toggle('hidden', !canRead && !scoped && !op?.counting);
    searchUI('return').classList.toggle('hidden', !scoped);
    searchUI('focused-book').textContent = op?.focusedBook || '';
    searchUI('copy-page').classList.toggle('hidden', !canRead);
    searchUI('collect').classList.toggle('hidden', !canRead);
    updateCollection();
    searchUI('breakdown').classList.toggle('hidden', scoped || !op?.basePayload || op.localResults != null ||
      !op.pageComplete || Boolean(contentSearchMeta.bookCounts.length) || (!canRead && !op.counting));
    searchUI('breakdown').disabled = busy || Boolean(op?.counting);
    searchUI('jump-wrap').classList.toggle('hidden', pages < 2);
    searchUI('jump-go').classList.toggle('hidden', pages < 2);
    if (pages > 1) {
      searchUI('jump').max = String(pages);
      searchUI('jump').value = String(1 + Math.floor(op.pageOffset / op.pageSize));
      searchUI('jump').dataset.tooltip = t('מספר עמוד') + ' (1–' + pages + ')';
    }
  }

  function stopContentSearch() {
    const operation = contentSearchOperation;
    if (!operation || contentSearchResults.getAttribute('aria-busy') !== 'true') return;
    if (operation.counting) {
      operation.counting = false;
      void cancelActiveContentSearch();
      searchUI('action-feedback').textContent = t('הספירה נעצרה.');
      return;
    }
    const kept = operation.pageResults.slice(0, contentSearchResults.childElementCount);
    void cancelActiveContentSearch();
    operation.pageResults = kept;
    operation.pageComplete = false;
    contentSearchMeta.truncated = true;
    contentSearchStatus.textContent = t(kept.length ? 'החיפוש נעצר. מוצגות תוצאות חלקיות.' : 'החיפוש נעצר.');
    searchUI('action-feedback').textContent = '';
    updateContentSearchPagination();
    contentSearchInput.focus({ preventScroll: true });
  }

  function jumpToPage() {
    const op = contentSearchOperation;
    const pages = resultPageCount();
    if (!op?.pageComplete || pages < 2) return;
    const page = contentInteger(searchUI('jump').value, 1, 1, pages);
    searchUI('jump').value = String(page);
    void navigateContentSearchPage(page - 1 - Math.floor(op.pageOffset / op.pageSize));
  }

  // Counts are requested only on demand unless explicitly enabled for all
  // searches. Never load a full catalogue to populate the breakdown.
  async function loadBookBreakdown() {
    const op = contentSearchOperation;
    if (!op?.basePayload || op.localResults || op.parentPage || !op.pageComplete || op.counting ||
        contentSearchLoadingMore || pluginSuspended) return;
    if (op.cancelled) { op.sequence = contentSearchSequence; op.cancelled = false; }
    const sequence = op.sequence;
    if (!isCurrentContentSearch(sequence)) return;
    const feedback = searchUI('action-feedback');
    feedback.textContent = t('סופר תוצאות לפי ספר…');
    op.counting = true;
    contentSearchResults.setAttribute('aria-busy', 'true');
    updateContentSearchPagination();
    try {
      const { meta } = await collectSearchQueryPage({
        ...op.basePayload, offset: 0, limit: 1, includeBookCounts: true
      }, sequence);
      if (!isCurrentContentSearch(sequence)) return;
      if (meta.total != null && contentSearchMeta.total != null && meta.total !== contentSearchMeta.total) {
        feedback.textContent = t('הספרייה השתנתה. יש להריץ שוב את החיפוש.');
        return;
      }
      if (!meta.bookCounts.length) {
        feedback.textContent = t('אוצריא לא החזירה ספירה לפי ספר.');
        return;
      }
      op.requestedCounts = meta.bookCounts;
      contentSearchMeta.bookCounts = meta.bookCounts;
      contentBookCountsPanel.open = true;
      renderContentBookCounts();
      feedback.textContent = meta.truncated ? t('הספירה חלקית.') : '';
      searchUI('filter-counts').focus({ preventScroll: true });
    } catch {
      if (isCurrentContentSearch(sequence)) feedback.textContent = t('לא ניתן לקבל כעת ספירה לפי ספר.');
    } finally {
      if (isCurrentContentSearch(sequence)) {
        op.counting = false;
        contentSearchResults.setAttribute('aria-busy', 'false');
        updateContentSearchPagination();
      }
    }
  }

  function countBookIdentity(book) {
    if (book.bookUid) return { bookUid: book.bookUid };
    const id = numericBookId(book.id);
    if (id === null && !book.bookId) return null;
    return { ...(id === null ? { bookId: book.bookId } : { id }),
      ...(book.source ? { source: book.source } : {}), ...(book.type ? { type: book.type } : {}) };
  }

  async function focusCountedBook(book) {
    const original = contentSearchOperation;
    const identity = countBookIdentity(book);
    if (!identity || !original?.pageComplete || original.parentPage || original.localResults ||
        !original.basePayload || original.counting || contentSearchLoadingMore) return;
    const parentPage = {
      query: original.query, payload: original.basePayload, rows: original.pageResults, meta: contentSearchMeta,
      scroll: contentSearchResults.scrollTop, active: activeContentResultIndex, status: contentSearchStatus.textContent,
      filter: searchUI('filter-counts').value, opened: contentBookCountsPanel.open, requestedCounts: original.requestedCounts
    };
    const op = newContentSearchOperation(original.inputQuery);
    op.parentPage = parentPage;
    op.focusedBook = book.title || book.bookId;
    op.query = original.query;
    op.pageSize = original.pageSize;
    op.basePayload = freezeContentSearchPayload({
      ...original.basePayload, books: [identity], offset: 0, includeBookCounts: false
    });
    contentSearchBasePayload = op.basePayload;
    resetContentSearchMeta();
    const sequence = op.sequence;
    contentSearchStatus.textContent = t('מחפש בתוכן הספרים…');
    contentSearchResults.setAttribute('aria-busy', 'true');
    updateContentSearchPagination();
    try {
      await fetchContentSearchPage(0, sequence);
      if (isCurrentContentSearch(sequence) && !op.pageResults.length) contentSearchStatus.textContent = t('לא נמצאו תוצאות בתוכן הספרים.');
    } catch {
      if (isCurrentContentSearch(sequence)) contentSearchStatus.textContent = t('החיפוש בספר נכשל. ניתן לחזור לכל התוצאות.');
    } finally {
      if (isCurrentContentSearch(sequence)) {
        contentSearchResults.setAttribute('aria-busy', 'false');
        updateContentSearchPagination();
      }
    }
  }

  async function returnToSearchResults() {
    const focused = contentSearchOperation;
    const page = focused?.parentPage;
    if (!page) return;
    const op = newContentSearchOperation(focused.inputQuery);
    const sequence = op.sequence;
    op.query = page.query;
    op.basePayload = contentSearchBasePayload = page.payload;
    op.pageSize = focused.pageSize;
    op.requestedCounts = page.requestedCounts;
    resetContentSearchMeta();
    prepareContentSearchPage(page.meta.offset, page.meta);
    queueContentSearchResults(page.rows, sequence, null);
    op.pageComplete = true;
    saveContentSearchPage(op, page.meta);
    contentSearchResults.setAttribute('aria-busy', 'true');
    await waitForContentSearchRender(sequence);
    if (!isCurrentContentSearch(sequence)) return;
    contentSearchResults.setAttribute('aria-busy', 'false');
    searchUI('filter-counts').value = page.filter;
    contentBookCountsPanel.open = page.opened;
    contentSearchResults.scrollTop = page.scroll;
    activeContentResultIndex = syncComboboxActiveOption(contentSearchInput, contentSearchResults, page.active, 'content-result-option');
    renderContentSearchMeta();
    contentSearchStatus.textContent = page.status;
  }

  searchUI('return').addEventListener('click', () => void returnToSearchResults());
  searchUI('breakdown').addEventListener('click', () => void loadBookBreakdown());
  searchUI('filter-counts').addEventListener('input', () => {
    contentBookCountsVisibleLimit = 100;
    renderContentBookCounts();
  });
  searchUI('filter-counts').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    contentBookCountsList.querySelector('button.content-search-book-count-row:not(:disabled)')?.click();
  });
  searchUI('stop').addEventListener('click', stopContentSearch);
  searchUI('copy-page').addEventListener('click', () => {
    if (contentSearchOperation) void copySearchRows(contentSearchOperation.pageResults, searchUI('action-feedback'));
  });
  searchUI('jump-go').addEventListener('click', jumpToPage);
  searchUI('jump').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') { event.preventDefault(); jumpToPage(); }
  });

  function renderContentBookCounts() {
    if (contentSearchOperation?.requestedCounts && !contentSearchMeta.bookCounts.length) {
      contentSearchMeta.bookCounts = contentSearchOperation.requestedCounts;
    }
    const counts = Array.isArray(contentSearchMeta.bookCounts) ? contentSearchMeta.bookCounts : [];
    contentBookCountsPanel.classList.toggle('hidden', !counts.length);
    if (!counts.length) { contentBookCountsList.replaceChildren(); return; }
    contentBookCountsSummary.textContent = `פירוט לפי ספר (${counts.length})`;
    // Closed details do not sort or construct rows. Only the visible slice is
    // materialized even after the user opens a very large count breakdown.
    if (!contentBookCountsPanel.open) return;
    const filter = normalizeSearchText(searchUI('filter-counts').value);
    const ordered = counts.filter((entry) => Number(entry?.count) > 0 &&
      (!filter || normalizeSearchText(entry.title || entry.bookId || '').includes(filter))).sort((a, b) =>
      Number(b.count) - Number(a.count) || String(a.title || a.bookId || '').localeCompare(String(b.title || b.bookId || ''), uiLocale()));
    const fragment = document.createDocumentFragment();
    for (const entry of ordered.slice(0, contentBookCountsVisibleLimit)) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'content-search-book-count-row';
      row.disabled = !countBookIdentity(entry) || !contentSearchOperation?.basePayload;
      row.addEventListener('click', () => void focusCountedBook(entry));
      const title = document.createElement('span');
      title.dataset.i18nSkip = '';
      title.textContent = String(entry.title || entry.bookId || 'ספר');
      const count = document.createElement('span');
      count.textContent = Number(entry.count).toLocaleString(uiLocale());
      row.append(title, count);
      fragment.append(row);
    }
    if (ordered.length > contentBookCountsVisibleLimit) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'secondary compact';
      more.textContent = 'הצג עוד 100 ספרים';
      more.addEventListener('click', () => { contentBookCountsVisibleLimit += 100; renderContentBookCounts(); });
      fragment.append(more);
    }
    if (!ordered.length) fragment.append(t('לא נמצאו ספרים תואמים.'));
    contentBookCountsList.replaceChildren(fragment);
  }

  function contentSearchSummaryText() {
    const shown = contentSearchOperation?.pageResults.length || 0;
    const parts = [];
    if (Number.isFinite(contentSearchMeta.total)) parts.push(`נמצאו ${contentSearchMeta.total.toLocaleString(uiLocale())} תוצאות`);
    else if (shown) parts.push(`הוצגו ${shown.toLocaleString(uiLocale())} תוצאות`);
    if (Number.isFinite(contentSearchMeta.groupCount)) parts.push(`${contentSearchMeta.groupCount.toLocaleString(uiLocale())} קבוצות`);
    if (contentSearchMeta.truncated) parts.push('התוצאות חלקיות בגלל מגבלת החיפוש');
    return parts.join(' · ');
  }

  function contentSearchCanLoadNext() {
    const operation = contentSearchOperation;
    if (!operation || !operation.pageResults.length || !operation.pageComplete) return false;
    const next = operation.pageOffset + operation.pageSize;
    if (operation.localResults) return next < operation.localResults.length;
    const total = contentSearchMeta.groupCount ?? contentSearchMeta.total;
    const belowTotal = Number.isFinite(total) ? next < total : contentSearchMeta.pageResultCount >= operation.pageSize;
    // A truncated engine scan may still have additional already-known hits to
    // page through. Truncation is reported separately from pagination.
    return next < contentSearchCapabilities.maxResultWindow && belowTotal;
  }

  function updateContentSearchPagination() {
    const operation = contentSearchOperation;
    updateResultTools();
    const canNext = contentSearchCanLoadNext();
    const canPrevious = Boolean(operation && operation.pageOffset > 0 && operation.pageComplete);
    contentSearchLoadMore.classList.toggle('hidden', !canNext);
    contentSearchPrevious.classList.toggle('hidden', !canPrevious);
    const changedQuery = operation && contentSearchInput.value.trim() !== operation.inputQuery;
    contentSearchLoadMore.disabled = Boolean(operation?.counting) || contentSearchLoadingMore || !canNext || Boolean(changedQuery);
    contentSearchPrevious.disabled = Boolean(operation?.counting) || contentSearchLoadingMore || !canPrevious || Boolean(changedQuery);
    const count = operation?.pageResults.length || 0;
    contentSearchPageStatus.textContent = count
      ? `עמוד ${Math.floor(operation.pageOffset / operation.pageSize) + 1} · ${count} תוצאות בעמוד`
      : '';
  }

  function renderContentSearchMeta() {
    renderContentBookCounts();
    const summary = contentSearchSummaryText();
    const notice = contentSearchOperation?.notice;
    if (summary || notice) contentSearchStatus.textContent = [summary, notice].filter(Boolean).join(' · ');
    updateContentSearchPagination();
  }

  function contentSearchResultKey(result) {
    const id = numericBookId(result?.id);
    const identity = result?.bookUid ? `uid:${result.bookUid}` : id !== null
      ? `${String(result?.source || '')}:${String(result?.type || '')}:${id}`
      : `${String(result?.source || '')}:${String(result?.type || '')}:${String(result?.bookId || result?.book || '')}`;
    return JSON.stringify([
      identity,
      Math.max(0, Number(result?.index) || 0),
      String(result?.reference || ''),
      String(result?.text || ''),
      result?.matchOffset ?? null
    ]);
  }

  async function openSearchResult(result, button) {
    if (button.disabled) return;
    button.disabled = true;
    const resultSearchPayload = result.openSearchPayload || contentSearchBasePayload;
    const resultSearchQuery = String(
      result.openSearchQuery ?? resultSearchPayload?.query ?? (contentSearchEffectiveQuery || contentSearchInput.value || '')
    ).trim();
    const payload = {
      index: cardPositionIndex(result, result.index),
      // Match the table-search plugin's native opening path: the exact
      // engine result index plus the exact query text that produced it.
      // Otzaria owns the reader's search-result highlighting.
      ...(resultSearchQuery ? { searchQuery: resultSearchQuery } : {}),
      navigateToPositionIfReused: true
    };
    const stableBookUid = String(result.bookUid || '').trim();
    const id = numericBookId(result.id);
    const resolvedBookId = String(result.bookId || result.book || '').trim();
    if (stableBookUid) payload.bookUid = stableBookUid;
    else {
      if (id !== null) payload.id = id;
      if (resolvedBookId) payload.bookId = resolvedBookId;
    }
    if (result.type) payload.type = result.type;
    if (result.source) payload.source = result.source;
    try {
      const response = await window.Otzaria.call('reader.openBook', payload);
      if (unwrapHostResponse(response) !== true) throw new Error('reader.openBook returned false');
      if (searchUI('preview').open) searchUI('preview').close();
      closeContentSearchHistory();
      await closeHomeAfterNavigation();
    } catch (error) {
      (searchUI('preview').open ? searchUI('preview-feedback') : contentSearchStatus).textContent = t('לא ניתן לפתוח את התוצאה.');
      console.error('[home-page] Content search result could not be opened', error);
    } finally {
      button.disabled = false;
    }

  }

  function resultText(result) {
    if (result.error === 'forbidden') return '';
    return stripSearchDisplayMarkup(result.text || '');
  }

  function resultSource(result) {
    return [result.book || result.bookId, stripSearchDisplayMarkup(result.reference || result.categoryPath || '')]
      .filter(Boolean).join(' · ');
  }

  function renderSearchSnippet(node, hit) {
    const text = resultText(hit);
    if (!text) {
      node.removeAttribute('data-i18n-skip');
      node.textContent = t(hit.error === 'forbidden' ? 'התצוגה המקדימה מוגבלת בספר זה.' : 'אין תצוגה מקדימה. ניתן לפתוח את המקור.');
      return;
    }
    node.dataset.i18nSkip = '';
    const query = hit.highlightQuery ?? hit.openSearchPayload?.query ?? (contentSearchEffectiveQuery || contentSearchInput.value);
    appendHighlightedSearchText(node, text, query, hit.openSearchPayload);
  }

  async function copySearchRows(rows, feedback) {
    const content = rows.map((hit) => [resultSource(hit), resultText(hit)].filter(Boolean).join('\n')).join('\n\n');
    return writeSearchText(content, feedback);
  }

  async function writeSearchText(content, feedback) {
    if (!content) return;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(content);
      else {
        // Some Windows WebViews lack the async clipboard API on local pages.
        const area = document.createElement('textarea');
        const focus = document.activeElement;
        area.className = 'search-copy-buffer';
        area.value = content;
        (feedback.closest('dialog') || document.body).append(area);
        try {
          area.select();
          if (!document.execCommand('copy')) throw new Error('Copy refused');
        } finally { area.remove(); focus?.focus({ preventScroll: true }); }
      }
      feedback.textContent = t('הועתק ללוח');
    } catch { feedback.textContent = t('ההעתקה ללוח לא זמינה.'); }
  }

  let previewIndex = -1;
  let previewSources = [];
  let previewSource = null;
  let previewGeneration = 0;
  let contextGeneration = 0;
  let previewReturnFocus = null;

  function resetPreviewContext() {
    ++contextGeneration;
    for (const id of ['before-more', 'after-more', 'copy-context']) {
      searchUI(id).classList.add('hidden');
      searchUI(id).onclick = null;
    }
    searchUI('context-before').replaceChildren();
    searchUI('context-after').replaceChildren();
    searchUI('context-status').replaceChildren();
    searchUI('preview-context').setAttribute('aria-expanded', 'false');
    searchUI('preview-context').textContent = t('הרחב הקשר');
    searchUI('preview-copy').textContent = t('העתק עם מקור');
  }

  function choosePreviewSource(which) {
    const result = previewSources[which];
    if (!result) return;
    ++previewGeneration;
    previewSource = result;
    updateCollection();
    resetPreviewContext();
    searchUI('preview-source').value = String(which);
    const locations = searchUI('location-list');
    locations.replaceChildren();
    for (const [i, source] of previewSources.entries()) {
      if (i === which) continue;
      // Retain one-click opening of additional places alongside source selection.
      const place = document.createElement('button');
      place.className = 'search-place';
      place.type = 'button';
      place.dataset.i18nSkip = '';
      place.textContent = resultSource(source);
      place.addEventListener('click', () => void openSearchResult(source, place));
      locations.append(place);
    }
    searchUI('preview-title').textContent = result.book || result.bookId || t('ספר');
    searchUI('preview-ref').textContent = [result.categoryPath, stripSearchDisplayMarkup(result.reference)]
      .filter(Boolean).join(' · ');
    searchUI('preview-feedback').textContent = '';
    searchUI('preview-copy').disabled = !resultText(result);
    searchUI('preview-add').disabled = false;
    renderSearchSnippet(searchUI('preview-text'), result);
    searchUI('preview').querySelector('.search-preview-body').scrollTop = 0;
  }

  function previewSearchResult(index) {
    const rows = contentSearchOperation?.pageResults || [];
    const result = rows[index];
    if (!result) return;
    const dialog = searchUI('preview');
    previewIndex = index;
    searchUI('preview-number').textContent = (index + 1) + ' / ' + rows.length;
    searchUI('preview-prev').disabled = index === 0;
    searchUI('preview-next').disabled = index === rows.length - 1;
    const siblings = Array.isArray(result.merged) ? result.merged : [];
    previewSources = [result, ...siblings.map(sibling => ({
      ...sibling, openSearchPayload:result.openSearchPayload, openSearchQuery:result.openSearchQuery
    }))];
    const select = searchUI('preview-source');
    select.replaceChildren();
    for (const [i, source] of previewSources.entries()) {
      const option = document.createElement('option');
      option.value = String(i);
      option.dataset.i18nSkip = '';
      option.textContent = (i+1) + '. ' + resultSource(source) +
        (source.categoryPath && source.reference ? ' · ' + source.categoryPath : '');
      select.append(option);
    }
    searchUI('source-picker').classList.toggle('hidden', !siblings.length);
    searchUI('locations').classList.toggle('hidden', !siblings.length);
    choosePreviewSource(0);
    if (!dialog.open) {
      previewReturnFocus = document.activeElement;
      dialog.showModal();
    }
  }

  function compactContextText(raw, before) {
    const value = String(raw || '').trim();
    return value.length <= 480 ? value : before ? '…' + value.slice(-480) : value.slice(0,480) + '…';
  }

  function verifiedPreviewLine(line, snippet, continuation = '') {
    const normalize = value => String(value || '').normalize('NFD')
      .replace(/\p{M}/gu, '').replace(/[^\p{Letter}\p{Number}]/gu, '').toLowerCase();
    const center = normalize(line);
    const expected = normalize(snippet);
    if (!center) return false;
    if (!snippet) return true; // A merged sibling may only have an exact UID and section.
    if (!expected) return false;
    const whole = center + normalize(continuation);
    const at = whole.indexOf(expected);
    return at >= 0 && at < center.length && whole.indexOf(expected, at+1) < 0;
  }

  async function expandPreviewContext() {
    let result = previewSource;
    const button = searchUI('preview-context');
    const status = searchUI('context-status');
    const expanded = button.getAttribute('aria-expanded') === 'true';
    resetPreviewContext();
    if (!result) return;
    if (expanded) { choosePreviewSource(Number(searchUI('preview-source').value)); return; }
    const index = result.index;
    const uid = String(result.bookUid || '').trim();
    const bookId = String(result.bookId || result.book || '').trim();
    const snippet = resultText(result);
    if (result.error === 'forbidden') {
      status.textContent = t('התצוגה המקדימה מוגבלת בספר זה.');
      return;
    }
    if (result.type !== 'text' || !uid || !bookId || !Number.isSafeInteger(index) || index < 0 ||
        (!snippet && result === previewSources[0])) {
      status.textContent = t('ההקשר זמין לשורות טקסט מזוהות בלבד.');
      return;
    }
    const ticket = contextGeneration;
    const search = contentSearchOperation;
    const current = () => ticket === contextGeneration && searchUI('preview').open &&
      search === contentSearchOperation && !search?.cancelled && previewSource === result;
    button.setAttribute('aria-expanded','true');
    button.textContent = t('צמצם הקשר');
    status.textContent = t('טוען את ההקשר…');
    const section = async sectionIndex => {
      if (sectionIndex < 0 || !current()) return '';
      try {
        const data = unwrapHostResponse(await window.Otzaria.call('reader.getSectionTextMap', {
          bookUid:uid, bookId, sectionIndex, layer:'rendered',
          includeWords:false, includeChars:false, includeSourceMap:false
        }));
        if (!current() || data?.sectionIndex !== sectionIndex || data.bookId !== bookId ||
            (data.bookUid && data.bookUid !== uid) || typeof data.renderedText !== 'string') return '';
        return data.renderedText.trim();
      } catch { return ''; }
    };
    const center = await section(index);
    if (!current()) return;
    const lines = snippet.split(/\r?\n/);
    const end = result.continuesToNextLine ? (result.matchEndIndex ?? index + lines.length - 1) : index;
    // A bounded snippet may not show the actual end of a long match. Do not
    // infer an adjacent section from a clipped or unverifiable continuation.
    let verified = !result.continuesToNextLine && verifiedPreviewLine(center, snippet);
    if (result.continuesToNextLine && lines.length > 1 && lines.length <= 12 &&
        end === index + lines.length - 1 && verifiedPreviewLine(center, lines[0])) {
      const rest = await Promise.all(lines.slice(1).map((_, i) => section(index + i + 1)));
      if (!current()) return;
      verified = rest.every((line, i) => verifiedPreviewLine(line, lines[i + 1])) &&
        verifiedPreviewLine(center, snippet, rest.join('\n'));
    }
    if (!verified) {
      resetPreviewContext();
      status.textContent = t('אין הקשר מאומת למיקום הזה.');
      return;
    }
    const [before, after] = await Promise.all([section(index-1), section(end+1)]);
    if (!current()) return;
    searchUI('context-before').textContent = compactContextText(before,true);
    searchUI('context-after').textContent = compactContextText(after,false);
    if (!snippet) {
      const text = compactContextText(center,false);
      previewSource = result = { ...result, text };
      renderSearchSnippet(searchUI('preview-text'), previewSource);
      searchUI('preview-copy').disabled = false;
    }
    const copy = searchUI('copy-context');
    copy.classList.toggle('hidden', !before && !after);
    copy.onclick = () => {
      if (!current()) return;
      const visible = ['context-before', 'preview-text', 'context-after'].map(id => searchUI(id).textContent);
      void writeSearchText([resultSource(result), ...visible].filter(Boolean).join('\n'), searchUI('preview-feedback'));
    };
    function offerMore(direction, first, offset) {
      const more = searchUI(direction + '-more');
      const target = searchUI('context-' + direction);
      const backwards = direction === 'before';
      let next = offset;
      let count = 1;
      more.disabled = false;
      more.classList.toggle('hidden', !first || next < 0);
      more.onclick = async () => {
        if (!current() || more.disabled) return;
        more.disabled = true;
        const line = await section(next);
        if (!current()) return;
        if (!line) {
          more.classList.add('hidden');
          status.textContent = t('אין קטעים סמוכים זמינים.');
          return;
        }
        const text = compactContextText(line, backwards);
        const body = target.closest('.search-preview-body');
        const anchor = searchUI('preview-text');
        const previous = anchor.getBoundingClientRect().top;
        if (backwards) target.prepend(text + '\n');
        else target.append('\n' + text);
        if (backwards) body.scrollTop += anchor.getBoundingClientRect().top - previous;
        next += backwards ? -1 : 1;
        more.disabled = false;
        more.classList.toggle('hidden', ++count >= 12 || next < 0);
        status.textContent = '';
      };
    }
    offerMore('before', before, index - 2);
    offerMore('after', after, end + 2);
    status.textContent = t(before || after || !snippet
      ? 'ההעתקה כוללת רק את הקטע הנבחר ואת מקורו.' : 'אין קטעים סמוכים זמינים.');
    searchUI('preview-text').scrollIntoView({block:'nearest'});
  }

  function previewCardBook(hit) {
    if (!hit || !Number.isSafeInteger(hit.index) || hit.index < 0 ||
        (!String(hit.bookUid || '').trim() && !hit.external &&
        (numericBookId(hit.id) === null || !hit.source))) return null;
    const ref = stripSearchDisplayMarkup(hit.reference || '');
    const index = cardPositionIndex(hit, hit.index);
    return sanitizeCardBook({ ...hit, title:hit.book || hit.bookId || hit.title, index,
      ref, positions:[{index,ref}], positionMode:'fixed' });
  }

  function collectionKey(hit) {
    return JSON.stringify([cardBookIdentityKey(hit), hit.index]);
  }

  function updateCollection() {
    const op = contentSearchOperation;
    const selection = op?.collection;
    const active = !!selection;
    const button = searchUI('collect');
    button.textContent = t(active ? 'ביטול איסוף' : 'איסוף מקורות');
    button.setAttribute('aria-pressed', String(active));
    const add = searchUI('collect-add');
    add.classList.toggle('hidden', !selection?.size);
    add.textContent = t('הוסף לכרטיס') + ' (' + (selection?.size || 0) + ')';
    for (const box of contentSearchResults.querySelectorAll('.collect-source')) {
      box.classList.toggle('hidden', !active);
      box.checked = !!selection?.has(box.value);
    }
    const chosen = !!previewSource && selection?.has(collectionKey(previewSource));
    searchUI('preview-collect').setAttribute('aria-pressed', String(!!chosen));
    searchUI('preview-collect').textContent = t(chosen ? 'הסר מהבחירה' : 'בחר מקור');
  }

  async function toggleSource(hit, feedback) {
    const op = contentSearchOperation;
    if (!hit || !op || op.cancelled) return;
    const selected = op.collection ||= new Map();
    const key = collectionKey(hit);
    const ticket = previewGeneration;
    const current = () => op === contentSearchOperation && !op.cancelled &&
      op.collection === selected && (feedback !== searchUI('preview-feedback') || ticket === previewGeneration);
    try {
      if (selected.has(key)) selected.delete(key);
      else {
        const book = await exactSourceBook(hit);
        if (!current()) return;
        if (selected.size >= CARD_MAX_BOOKS) { feedback.textContent = t('הבחירה הגיעה למגבלת הכרטיס.'); return; }
        selected.set(key, book);
      }
      feedback.textContent = t('מקורות שנבחרו') + ' ' + selected.size;
    } catch {
      if (current()) feedback.textContent = t('אין זיהוי ודאי של הספר והמיקום להוספה לכרטיס.');
    } finally { updateCollection(); }
  }

  async function exactSourceBook(hit) {
    if (!hit.type && hit.bookUid) {
      const metadata = unwrapHostResponse(await window.Otzaria.call('library.getBookMetadata', {bookUid:hit.bookUid}));
      if (metadata?.bookUid === hit.bookUid) hit = {...metadata, ...hit, type:metadata.type};
    }
    const book = previewCardBook(hit);
    if (!book) throw new Error('Missing exact result identity');
    return book;
  }

  function planCollectedBooks(existing, picked) {
    const books = cloneData(existing);
    let added = 0;
    for (const book of picked) {
      const position = book.positions[0];
      const matches = books.filter(item => item.positionMode !== 'last' && sameCardBook(item, book));
      if (matches.some(item => item.positions.some(p => p.index === position.index))) continue;
      if (matches.length) {
        if (matches[0].positions.length >= CARD_MAX_POSITIONS_PER_BOOK) return null;
        matches[0].positions.push({ ...position });
      } else {
        if (books.length >= CARD_MAX_BOOKS) return null;
        books.push(cloneData(book));
      }
      added++;
    }
    return { books, added };
  }

  searchUI('collect').addEventListener('click', () => {
    const op = contentSearchOperation;
    if (!op || op.cancelled) return;
    op.collection = op.collection ? null : new Map();
    searchUI('action-feedback').textContent = '';
    updateCollection();
  });
  searchUI('preview-collect').addEventListener('click', () => void toggleSource(previewSource, searchUI('preview-feedback')));
  searchUI('collect-add').addEventListener('click', async () => {
    const op = contentSearchOperation;
    if (cardsLoadPromise) await cardsLoadPromise;
    if (op !== contentSearchOperation || op?.cancelled || !op?.collection?.size) return;
    const picked = [...op.collection.values()];
    if (!planCollectedBooks([], picked)) {
      searchUI('action-feedback').textContent = t('הבחירה הגיעה למגבלת הכרטיס.');
      return;
    }
    openToolbarCardPicker(picked);
  });

  async function addPreviewToCard() {
    const source = previewSource;
    const ticket = previewGeneration;
    const search = contentSearchOperation;
    const current = () => ticket === previewGeneration && searchUI('preview').open &&
      search === contentSearchOperation && !search?.cancelled;
    if (!source) return;
    const add = searchUI('preview-add');
    add.disabled = true;
    try {
      if (cardsLoadPromise) await cardsLoadPromise;
      if (!current()) return;
      const book = await exactSourceBook(source);
      if (!current()) return;
      openToolbarCardPicker(book);
    } catch {
      if (current()) searchUI('preview-feedback').textContent = t('אין זיהוי ודאי של הספר והמיקום להוספה לכרטיס.');
    } finally { if (ticket === previewGeneration) add.disabled = false; }
  }

  searchUI('preview-add').addEventListener('click', () => void addPreviewToCard());
  searchUI('preview-context').addEventListener('click', () => void expandPreviewContext());
  searchUI('preview-source').addEventListener('change', event => choosePreviewSource(Number(event.target.value)));
  searchUI('preview-close').addEventListener('click', () => searchUI('preview').close());
  searchUI('preview').addEventListener('close', () => {
    if (searchUI('preview').open) return;
    ++previewGeneration;
    resetPreviewContext();
    previewSource = null;
    previewSources = [];
    searchUI('preview-source').replaceChildren();
    searchUI('location-list').replaceChildren();
    searchUI('preview-text').replaceChildren();
    previewIndex = -1;
    // The close event is asynchronous. Do not steal focus from a card or
    // menu that the user has already activated after dismissing the dialog.
    const active = document.activeElement;
    if (previewReturnFocus?.isConnected && (!active || active === document.body || searchUI('preview').contains(active))) {
      previewReturnFocus.focus({preventScroll:true});
    }
    previewReturnFocus = null;
  });
  searchUI('preview-prev').addEventListener('click', () => previewSearchResult(previewIndex - 1));
  searchUI('preview-next').addEventListener('click', () => previewSearchResult(previewIndex + 1));
  searchUI('preview-open').addEventListener('click', event => {
    if (previewSource) void openSearchResult(previewSource, event.currentTarget);
  });
  searchUI('preview-copy').addEventListener('click', () => {
    if (previewSource) void copySearchRows([previewSource], searchUI('preview-feedback'));
  });
  searchUI('preview').addEventListener('keydown', event => {
    if (event.target === searchUI('preview-source') || (event.key !== 'PageDown' && event.key !== 'PageUp')) return;
    event.preventDefault();
    previewSearchResult(previewIndex + (event.key === 'PageDown' ? 1 : -1));
  });

  function appendContentResults(found) {
    const fragment = document.createDocumentFragment();
    for (const result of Array.isArray(found) ? found : []) {
      const button = document.createElement('button');
      const title = document.createElement('span');
      const ref = document.createElement('span');
      const meta = document.createElement('span');
      const snippet = document.createElement('span');
      button.type = 'button';
      button.className = 'content-result';
      button.id = `content-result-option-${contentSearchOperation?.sessionId || 0}-${(contentSearchOperation?.pageOffset || 0) + contentSearchResults.children.length + fragment.childNodes.length}`;
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', 'false');
      title.className = 'content-result-title';
      title.textContent = String(result.book || result.bookId || 'ספר');
      ref.className = 'content-result-ref';
      ref.textContent = stripSearchDisplayMarkup(result.reference || result.categoryPath || '');
      meta.className = 'content-result-meta';
      meta.append(title, ref);
      const mergedCount = Math.max(0, Math.trunc(Number(result.mergedCount) || 0));
      if (mergedCount > 1) {
        const mergedBadge = document.createElement('span');
        mergedBadge.className = 'content-result-merged-count';
        mergedBadge.textContent = `${mergedCount.toLocaleString(uiLocale())} מקומות`;
        mergedBadge.dataset.tooltip = 'מספר ההתאמות שאוחדו לתוצאה זו';
        meta.append(mergedBadge);
      }
      snippet.className = 'content-result-snippet';
      snippet.dataset.i18nSkip = '';
      ref.dataset.i18nSkip = '';
      title.dataset.i18nSkip = '';
      renderSearchSnippet(snippet, result);
      button.append(meta, snippet);
      button.addEventListener('click', () => void openSearchResult(result, button));
      const row = document.createElement('div');
      row.className = 'content-hit-row';
      row.setAttribute('role', 'presentation');
      const preview = document.createElement('button');
      preview.type = 'button';
      preview.className = 'search-preview-trigger';
      preview.dataset.comboboxAction = '';
      preview.setAttribute('aria-haspopup', 'dialog');
      preview.setAttribute('aria-label', t('תצוגה מקדימה ומקורות') + ' · ' + resultSource(result));
      preview.dataset.tooltip = t('תצוגה מקדימה ומקורות') + ' (F4)';
      const position = contentSearchResults.childElementCount + fragment.childElementCount;
      const show = () => previewSearchResult(position);
      preview.addEventListener('click', show);
      if (result.merged?.length && meta.querySelector('.content-result-merged-count')) {
        preview.append(meta.querySelector('.content-result-merged-count'));
      }
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.className = 'collect-source';
      box.value = collectionKey(result);
      box.checked = !!contentSearchOperation?.collection?.has(box.value);
      box.classList.toggle('hidden', !contentSearchOperation?.collection);
      box.setAttribute('aria-label', t('בחר מקור') + ' ' + resultSource(result));
      box.addEventListener('change', () => void toggleSource(result, searchUI('action-feedback')));
      row.append(box, button, preview);
      fragment.append(row);
    }
    contentSearchResults.append(fragment);
    contentSearchResults.classList.toggle('hidden', !contentSearchResults.children.length);
    activeContentResultIndex = syncComboboxActiveOption(
      contentSearchInput,
      contentSearchResults,
      activeContentResultIndex,
      'content-result-option'
    );
  }

  function escapeSearchRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function appendHighlightedSearchText(container, text, query, payload) {
    container.replaceChildren();
    // Never evaluate the user's Regex on the UI thread. All matches below
    // are literal words, including alternatives, from the submitted search.
    const alternatives = payload?.alternativeWords || {};
    const cacheKey = JSON.stringify([query, alternatives]);
    let pattern = contentHighlightPlans.get(cacheKey);
    if (pattern === undefined) {
      const terms = [query, ...Object.values(alternatives).flat()];
      const words = [...new Set(terms.flatMap(splitSearchWords).map(word =>
        word.replace(/\p{M}/gu, '')).filter(word => word && word.length <= 128))];
      const literal = (word) => Array.from(word, ch => {
        if (ch === '"') return '(?:["״“”]|[\\x27׳]{2})';
        if (ch === "'") return '[\\x27׳‘’]';
        return escapeSearchRegExp(ch) + (/[\u05d0-\u05ea]/u.test(ch) ? '\\p{M}*' : '');
      }).join('');
      const pieces = words.sort((a,b) => b.length - a.length).slice(0, 128).map(literal);
      pattern = pieces.length ? new RegExp(pieces.join('|'), 'giu') : null;
      contentHighlightPlans.set(cacheKey, pattern);
      if (contentHighlightPlans.size > 16) contentHighlightPlans.delete(contentHighlightPlans.keys().next().value);
    }
    if (!pattern) { container.textContent = text; return; }
    pattern.lastIndex = 0;
    let offset = 0;
    for (const match of String(text).matchAll(pattern)) {
      if (match.index > offset) {
        container.append(document.createTextNode(text.slice(offset, match.index)));
      }
      const highlight = document.createElement('span');
      highlight.className = 'content-search-highlight';
      highlight.textContent = match[0];
      container.append(highlight);
      offset = match.index + match[0].length;
    }
    if (offset < text.length) container.append(document.createTextNode(text.slice(offset)));
  }

  function decodeSearchHtmlEntities(text) {
    const named = {
      nbsp: ' ', thinsp: ' ', ensp: ' ', emsp: ' ', amp: '&', lt: '<', gt: '>',
      quot: '"', apos: "'", hellip: '…', ndash: '–', mdash: '—', laquo: '«',
      raquo: '»', middot: '·'
    };
    return String(text || '').replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]*);/gi, (match, body) => {
      if (body[0] !== '#') return named[body.toLowerCase()] || '';
      const isHex = body[1]?.toLowerCase() === 'x';
      const code = Number.parseInt(body.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      return Number.isInteger(code) && code >= 0x20 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    });
  }

  function stripSearchDisplayMarkup(value) {
    return decodeSearchHtmlEntities(
      String(value || '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]*>/g, '')
    ).replace(/[ \t]+/g, ' ').replace(/\n[ \t]+/g, '\n').trim();
  }



  async function refreshSelectedCardScopeIdentity(sequence) {
    const selectedId = String(contentScope.cardId || '').trim();
    if (!selectedId) return null;
    const current = () => (sequence == null || isCurrentContentSearch(sequence)) && contentScope.cardId === selectedId;
    if (cardsLoadPromise) {
      if (sequence == null) await cardsLoadPromise;
      else await awaitContentSearchTask(cardsLoadPromise, sequence);
    }
    if (!current()) return null;
    const card = cards.find((item) => String(item.id) === selectedId);
    if (!card?.books?.length) throw new Error(t('הכרטיס שנבחר אינו זמין לחיפוש. בחר כרטיס אחר או נקה את הסינון.'));
    // Resolve only for this search. Searching must not edit the user's cards,
    // touch timestamps, rebuild the homepage or wait for storage writes.
    const before = card.books;
    function assertCardCurrent() {
      let snapshot;
      try { snapshot = localStorage.getItem(CARDS_STORAGE_KEY); } catch { /* isolated WebView */ }
      if (scopedCard() !== card || card.books !== before ||
          (snapshot !== undefined && snapshot !== loadedCardsLocalSnapshot)) {
        throw new Error(t('הכרטיסים השתנו בדף בית אחר. יש לפתוח מחדש את דף הבית כדי לרענן את הסינון.'));
      }
    }
    assertCardCurrent();
    const resolved = await resolveCardBooksCanonical(before, { isCurrent: current });
    if (!current()) return null;
    assertCardCurrent();
    return { id: selectedId, books: resolved };
  }

  function isCurrentContentSearch(sequence) {
    return sequence === contentSearchSequence && contentSearchOperation?.sequence === sequence &&
      !contentSearchOperation.cancelled && !pluginSuspended && document.visibilityState !== 'hidden';
  }

  function awaitContentSearchTask(promise, sequence) {
    if (!isCurrentContentSearch(sequence)) return Promise.reject(new Error('Search cancelled'));
    const operation = contentSearchOperation;
    return new Promise((resolve, reject) => {
      const cancel = () => reject(new Error('Search cancelled'));
      operation.cancelWaiters.add(cancel);
      Promise.resolve(promise).then(resolve, reject).finally(() => operation.cancelWaiters.delete(cancel));
    });
  }

  function closeContentIterator(iterator, operation) {
    if (!iterator || operation?.closedStreams.has(iterator)) return;
    operation?.closedStreams.add(iterator);
    operation?.streams.delete(iterator);
    try {
      const closing = iterator.return?.();
      if (closing?.catch) void closing.catch(() => {});
    } catch {}
  }

  function newContentSearchOperation(query) {
    void cancelActiveContentSearch();
    const sequence = contentSearchSequence;
    contentSearchOperation = {
      sequence, sessionId: sequence, inputQuery: query, query, cancelled: false,
      streams: new Set(), closedStreams: new WeakSet(), workers: new Set(), timers: new Set(), cancelWaiters: new Set(),
      pageResults: [], pages: new Map(), fingerprints: new Map(),
      pageOffset: 0, pageSize: 100, localResults: null, localMeta: null,
      basePayload: null, expectedTotal: null, expectedIndexVersion: null, pageComplete: false
    };
    contentHighlightPlans.clear();
    return contentSearchOperation;
  }

  function scheduleContentSearchRender() {
    if (!contentSearchRenderFrame && contentSearchRenderQueue.length) {
      contentSearchRenderFrame = requestAnimationFrame(flushContentSearchRenderQueue);
    }
  }

  function flushContentSearchRenderQueue() {
    contentSearchRenderFrame = 0;
    if (!isCurrentContentSearch(contentSearchSequence)) { resetContentSearchRenderQueue(); return; }
    const started = performance.now();
    let rendered = 0;
    while (contentSearchRenderQueue.length && rendered < CONTENT_RENDER_ROWS_PER_FRAME) {
      const entry = contentSearchRenderQueue.shift();
      if (entry.sequence !== contentSearchSequence) continue;
      appendContentResults([entry.result]);
      rendered += 1;
      if (performance.now() - started >= CONTENT_RENDER_BUDGET_MS) break;
    }
    window.HomeDiagnostics?.sample('search.render', performance.now() - started);
    window.HomeDiagnostics?.gauge('search.renderQueue', contentSearchRenderQueue.length);
    window.HomeDiagnostics?.gauge('search.results', contentSearchOperation?.pageResults.length || 0);
    if (contentSearchRenderQueue.length) { scheduleContentSearchRender(); return; }
    const waiters = contentSearchRenderWaiters;
    contentSearchRenderWaiters = [];
    for (const resolve of waiters) resolve();
  }

  function queueContentSearchResults(results, sequence, searchPayload = contentSearchBasePayload) {
    if (!Array.isArray(results) || !results.length || !isCurrentContentSearch(sequence)) return;
    const operation = contentSearchOperation;
    for (const result of results) {
      if (operation.pageResults.length >= operation.pageSize) break;
      const key = contentSearchResultKey(result);
      if (contentSearchResultKeys.has(key)) continue;
      contentSearchResultKeys.add(key);
      const row = result.openSearchPayload || !searchPayload ? result : { ...result, openSearchPayload: searchPayload };
      operation.pageResults.push(row);
      contentSearchRenderQueue.push({ result: row, sequence });
    }
    scheduleContentSearchRender();
  }

  function waitForContentSearchRender(sequence) {
    if (!isCurrentContentSearch(sequence)) return Promise.resolve();
    if (!contentSearchRenderFrame && !contentSearchRenderQueue.length) return Promise.resolve();
    return new Promise((resolve) => contentSearchRenderWaiters.push(resolve));
  }

  function resetContentSearchRenderQueue() {
    contentSearchRenderQueue = [];
    if (contentSearchRenderFrame) cancelAnimationFrame(contentSearchRenderFrame);
    contentSearchRenderFrame = 0;
    const waiters = contentSearchRenderWaiters;
    contentSearchRenderWaiters = [];
    for (const resolve of waiters) resolve();
  }

  function freezeContentSearchPayload(payload) {
    const snapshot = cloneData(payload);
    const freeze = (value) => {
      if (value && typeof value === 'object') {
        for (const child of Object.values(value)) freeze(child);
        Object.freeze(value);
      }
      return value;
    };
    return freeze(snapshot);
  }

  function prepareContentSearchPage(offset, meta) {
    resetContentSearchRenderQueue();
    contentSearchResults.replaceChildren();
    contentSearchResultKeys = new Set();
    contentSearchOperation.pageResults = [];
    contentSearchOperation.pageOffset = offset;
    contentSearchOperation.pageComplete = false;
    contentSearchMeta = meta;
    activeContentResultIndex = -1;
    contentSearchResults.classList.add('hidden');
    syncComboboxActiveOption(contentSearchInput, contentSearchResults, -1, 'content-result-option');
  }

  function contentPageFingerprint(rows) {
    // Store only small fingerprints of previous pages, never their text or DOM.
    let hash = 2166136261;
    for (const row of rows) {
      const key = contentSearchResultKey(row);
      for (let index = 0; index < key.length; index += 1) hash = Math.imul(hash ^ key.charCodeAt(index), 16777619);
    }
    return (hash >>> 0).toString(16);
  }

  function saveContentSearchPage(operation, meta) {
    const offset = operation.pageOffset;
    const fingerprint = contentPageFingerprint(operation.pageResults);
    const previous = operation.fingerprints.get(offset);
    const total = meta.groupCount ?? meta.total;
    let repeatsCachedPage = false;
    if (!operation.localResults) {
      const keys = new Set(operation.pageResults.map(contentSearchResultKey));
      for (const [cachedOffset, cached] of operation.pages) {
        if (cachedOffset !== offset && cached.results.some((row) => keys.has(contentSearchResultKey(row)))) { repeatsCachedPage = true; break; }
      }
    }
    if (repeatsCachedPage || (previous && previous !== fingerprint) ||
        (offset > 0 && operation.expectedTotal !== null && total !== null && operation.expectedTotal !== total) ||
        (operation.expectedIndexVersion !== null && meta.indexVersion !== null && operation.expectedIndexVersion !== meta.indexVersion)) {
      const error = new Error('Search index changed between pages');
      error.code = 'search_index_changed';
      throw error;
    }
    if (total !== null) operation.expectedTotal = total;
    if (meta.indexVersion !== null) operation.expectedIndexVersion = meta.indexVersion;
    operation.fingerprints.set(offset, fingerprint);
    operation.pages.delete(offset);
    operation.pages.set(offset, {
      results: operation.pageResults, meta: { ...meta }, savedAt: Date.now(), scrollTop: 0, activeIndex: -1
    });
    while (operation.pages.size > CONTENT_PAGE_CACHE_LIMIT) operation.pages.delete(operation.pages.keys().next().value);
    // The engine window is bounded; at most one tiny signature per page.
    while (operation.fingerprints.size > contentSearchCapabilities.maxResultWindow) operation.fingerprints.delete(operation.fingerprints.keys().next().value);
    window.HomeDiagnostics?.gauge('search.cachedPages', operation.pages.size);
  }

  async function fetchContentSearchPage(offset, sequence) {
    if (!isCurrentContentSearch(sequence)) return;
    const operation = contentSearchOperation;
    const previous = operation.pages.get(operation.pageOffset);
    if (previous) {
      previous.scrollTop = contentSearchResults.scrollTop;
      previous.activeIndex = activeContentResultIndex;
    }
    const cached = operation.pages.get(offset);
    if (cached && Date.now() - cached.savedAt < CONTENT_PAGE_CACHE_TTL_MS) {
      operation.pages.delete(offset);
      operation.pages.set(offset, cached);
      prepareContentSearchPage(offset, { ...cached.meta });
      queueContentSearchResults(cached.results, sequence, null);
      operation.pageComplete = true;
      await waitForContentSearchRender(sequence);
      if (!isCurrentContentSearch(sequence)) return;
      activeContentResultIndex = syncComboboxActiveOption(contentSearchInput, contentSearchResults, cached.activeIndex, 'content-result-option');
      contentSearchResults.scrollTop = cached.scrollTop;
      renderContentSearchMeta();
      return;
    }
    if (operation.localResults) {
      const meta = { ...operation.localMeta, offset, limit: operation.pageSize };
      const rows = operation.localResults.slice(offset, offset + operation.pageSize);
      meta.pageResultCount = rows.length;
      prepareContentSearchPage(offset, meta);
      queueContentSearchResults(rows, sequence, null);
      operation.pageComplete = true;
    } else {
      const limit = Math.min(operation.pageSize, contentSearchCapabilities.maxResultWindow - offset);
      if (limit < 1 || !operation.basePayload) return;
      const payload = freezeContentSearchPayload({ ...operation.basePayload, offset, limit });
      prepareContentSearchPage(offset, emptyContentSearchMeta(payload));
      await collectSearchQueryPage(payload, sequence, (chunk) => {
        captureContentSearchChunkMeta(chunk);
        queueContentSearchResults(chunk.results, sequence, operation.basePayload);
      });
      if (isCurrentContentSearch(sequence)) operation.pageComplete = true;
    }
    await waitForContentSearchRender(sequence);
    if (!isCurrentContentSearch(sequence)) return;
    saveContentSearchPage(operation, contentSearchMeta);
    contentSearchResults.scrollTop = 0;
    renderContentSearchMeta();
  }

  async function runCorrectedContentSearch(query, sequence) {
    if (!isCurrentContentSearch(sequence)) return;
    contentSearchEffectiveQuery = query;
    contentSearchOperation.query = query;
    const corrected = { ...contentSearchOperation.basePayload, query };
    // Preserve the original request's scope and options. Per-word settings
    // belong to the original text and must not be applied to corrected words.
    for (const key of ['wordOptions', 'alternativeWords', 'customSpacing']) delete corrected[key];
    contentSearchBasePayload = freezeContentSearchPayload(corrected);
    contentSearchOperation.basePayload = contentSearchBasePayload;
    contentSearchOperation.pages.clear();
    contentSearchOperation.fingerprints.clear();
    contentSearchOperation.expectedTotal = null;
    contentSearchOperation.expectedIndexVersion = null;
    await fetchContentSearchPage(0, sequence);
  }

  function uniqueWordPermutations(words) {
    const result = [];
    const used = new Array(words.length).fill(false);
    const current = [];
    function visit() {
      if (current.length === words.length) {
        // Repeated words can carry different alternatives/per-word options.
        // Preserve index permutations; deduplicate their effective payload later.
        result.push([...current]);
        return;
      }
      for (let i = 0; i < words.length; i += 1) {
        if (used[i]) continue;
        used[i] = true;
        current.push(i);
        visit();
        current.pop();
        used[i] = false;
      }
    }
    visit();
    return result;
  }

  function remapPermutationPayload(basePayload, words, order) {
    const payload = cloneData(basePayload);
    payload.query = order.map((index) => words[index]).join(' ');
    const newWordOptions = {};
    for (const [key, value] of Object.entries(basePayload.wordOptions || {})) {
      const match = /^(.*)_([0-9]+)$/.exec(key);
      if (!match) continue;
      const oldIndex = Number(match[2]);
      const newIndex = order.indexOf(oldIndex);
      if (newIndex >= 0) newWordOptions[`${words[oldIndex]}_${newIndex}`] = value;
    }
    if (Object.keys(newWordOptions).length) payload.wordOptions = newWordOptions;
    else delete payload.wordOptions;

    const newAlternatives = {};
    for (const [key, value] of Object.entries(basePayload.alternativeWords || {})) {
      const newIndex = order.indexOf(Number(key));
      if (newIndex >= 0) newAlternatives[String(newIndex)] = value;
    }
    if (Object.keys(newAlternatives).length) payload.alternativeWords = newAlternatives;
    else delete payload.alternativeWords;

    // Custom spacing is meaningful only when the original adjacent pair stays
    // adjacent and in the same direction in this permutation.
    const newSpacing = {};
    for (const [key, value] of Object.entries(basePayload.customSpacing || {})) {
      const [from, to] = key.split('-').map(Number);
      const newFrom = order.indexOf(from);
      const newTo = order.indexOf(to);
      if (newFrom >= 0 && newTo === newFrom + 1) newSpacing[`${newFrom}-${newTo}`] = value;
    }
    if (Object.keys(newSpacing).length) payload.customSpacing = newSpacing;
    else delete payload.customSpacing;
    return payload;
  }

  async function collectSearchQueryPage(payload, sequence, onChunk) {
    const meta = emptyContentSearchMeta(payload);
    if (!isCurrentContentSearch(sequence)) return { results: [], meta };
    const operation = contentSearchOperation;
    const iterable = window.Otzaria.call('search.query', payload);
    if (!iterable || typeof iterable[Symbol.asyncIterator] !== 'function') throw new Error('search.query stream is unavailable');
    const iterator = iterable[Symbol.asyncIterator]();
    operation.streams.add(iterator);
    activeContentIterator = iterator;
    const found = [];
    const limit = Math.max(1, Math.min(500, Number(payload.limit) || operation.pageSize));
    let completed = false;
    try {
      while (isCurrentContentSearch(sequence)) {
        const step = await awaitContentSearchTask(iterator.next(), sequence);
        if (!isCurrentContentSearch(sequence)) break;
        if (step.done) { completed = true; break; }
        const unwrapped = unwrapHostResponse(step.value);
        const chunk = unwrapped?.data && typeof unwrapped.data === 'object' &&
          !Array.isArray(unwrapped.results) ? unwrapped.data : unwrapped;
        if (chunk?.error && !Array.isArray(chunk.results)) {
          const error = new Error(chunk.error.message || String(chunk.error));
          error.code = chunk.error.code;
          throw error;
        }
        if (!chunk || typeof chunk !== 'object' ||
            (!Array.isArray(chunk.results) && !('total' in chunk) && !('groupCount' in chunk))) {
          throw new Error('search.query returned an unexpected response');
        }
        captureContentSearchChunkMeta(chunk, { target: meta });
        const rows = Array.isArray(chunk.results) ? chunk.results : [];
        const remaining = Math.max(0, limit - found.length);
        const accepted = rows.length > remaining ? rows.slice(0, remaining) : rows;
        found.push(...accepted);
        if (rows.length > remaining) meta.truncated = true;
        if (onChunk) onChunk({ ...chunk, results: accepted, truncated: meta.truncated });
        // Consume the bounded current page without awaiting DOM frames. The
        // host SDK has a finite chunk queue and does not provide backpressure.
        if (rows.length > remaining) break;
      }
      return isCurrentContentSearch(sequence) ? { results: found, meta } : { results: [], meta };
    } catch (error) {
      if (!isCurrentContentSearch(sequence)) return { results: [], meta };
      throw error;
    } finally {
      operation.streams.delete(iterator);
      if (activeContentIterator === iterator) activeContentIterator = null;
      if (!completed) closeContentIterator(iterator, operation);
    }
  }

  function isAnyOrderUnsupported(error) {
    const message = String(error?.message || error?.error || error || '');
    return /(?:unknown (?:parameter|argument)|unsupported|not supported|unrecognized)[^\n]*anyOrder|anyOrder[^\n]*(?:unsupported|not supported|unknown)/i.test(message);
  }

  async function presentLocalContentResults(found, sequence, { truncated = false, notice = '' } = {}) {
    if (!isCurrentContentSearch(sequence)) return;
    const operation = contentSearchOperation;
    operation.localResults = found;
    operation.localMeta = { ...emptyContentSearchMeta(), total: found.length, truncated };
    operation.notice = notice;
    await fetchContentSearchPage(0, sequence);
    if (!isCurrentContentSearch(sequence)) return;
    contentSearchStatus.textContent = [contentSearchSummaryText() || 'לא נמצאו תוצאות.', notice].filter(Boolean).join(' · ');
  }

  async function runAnyOrderContentSearch(query, sequence) {
    const words = splitSearchWords(query);
    if (words.length < 2) return false;
    const settings = readContentSettingsFromForm();
    if (settings.mode === 'advanced' && settings.wordMatchMode !== 'all') {
      contentSearchStatus.textContent = 'כדי לחפש את כל המילים בכל סדר, בחר „כל המילים” בהתאמת מילים.';
      return true;
    }
    const base = contentSearchPayload(query);
    const knownOldVersion = contentSearchHostVersion && comparePluginVersions(contentSearchHostVersion, '0.9.98.1') < 0;
    const nativeMode = (settings.mode === 'exact' || (settings.mode === 'advanced' && settings.proximityScope === 'wordDistance')) &&
      !Object.keys(base.customSpacing || {}).length;
    if (nativeMode && !knownOldVersion && nativeAnyOrderSupported !== false) {
      const nativePayload = freezeContentSearchPayload({ ...base, anyOrder: true });
      contentSearchBasePayload = nativePayload;
      contentSearchOperation.basePayload = nativePayload;
      try {
        await fetchContentSearchPage(0, sequence);
        if (!isCurrentContentSearch(sequence)) return true;
        nativeAnyOrderSupported = true;
        if (!contentSearchOperation.pageResults.length) contentSearchStatus.textContent = 'לא נמצאו תוצאות בכל סדרי המילים.';
        // A valid empty result confirms capability. It never triggers permutations.
        return true;
      } catch (error) {
        if (!isCurrentContentSearch(sequence)) return true;
        if (!isAnyOrderUnsupported(error)) throw error;
        nativeAnyOrderSupported = false;
      }
    }
    if (words.length > 4) {
      contentSearchStatus.textContent = 'שיטת הגיבוי לחיפוש בכל סדר תומכת בעד ארבע מילים. אפשר לפתוח את החיפוש באוצריא.';
      return true;
    }
    if (splitSearchWords(base.negativeQuery || '').length > 1) {
      contentSearchStatus.textContent = 'חיפוש בכל סדר עם כמה מילים מוחרגות דורש תמיכה מקורית של אוצריא. אפשר לעדכן את אוצריא או לפתוח את החיפוש בה.';
      return true;
    }
    const permutations = uniqueWordPermutations(words);
    const triedPayloads = new Set();
    const merged = new Map();
    const maxResults = 500;
    let truncated = false;
    let tried = 0;
    for (const order of permutations) {
      if (!isCurrentContentSearch(sequence)) return true;
      if (merged.size >= maxResults) { truncated = true; break; }
      const payload = freezeContentSearchPayload({ ...remapPermutationPayload(base, words, order), limit: Math.min(200, contentSearchCapabilities.maxLimit), offset: 0 });
      const signature = JSON.stringify(payload);
      if (triedPayloads.has(signature)) continue;
      triedPayloads.add(signature);
      contentSearchStatus.textContent = `מחפש בכל סדרי המילים (${++tried}/${permutations.length})…`;
      const page = await collectSearchQueryPage(payload, sequence);
      if (!isCurrentContentSearch(sequence)) return true;
      const total = page.meta.groupCount ?? page.meta.total;
      truncated ||= page.meta.truncated || (Number.isFinite(total) ? total > page.results.length : page.results.length >= payload.limit);
      for (const result of page.results) {
        const key = contentSearchResultKey(result);
        if (!merged.has(key)) merged.set(key, { ...result, openSearchQuery: payload.query, openSearchPayload: payload });
        if (merged.size >= maxResults) { truncated = true; break; }
      }
    }
    await presentLocalContentResults([...merged.values()], sequence, {
      truncated,
      notice: truncated ? 'שיטת הגיבוי מוגבלת ל־500 תוצאות ולדף אחד לכל סדר מילים; אפשר להמשיך בחיפוש באוצריא.' : ''
    });
    return true;
  }

  const REGEX_MAX_CHARS_PER_BOOK = 1024 * 1024;
  const REGEX_MAX_TOTAL_CHARS = 2 * 1024 * 1024;
  const REGEX_MAX_BOOKS = 8;
  const REGEX_MAX_CANDIDATES = 2000;
  const REGEX_MAX_RESULTS = 500;
  const REGEX_TOTAL_BUDGET_MS = 20000;
  const REGEX_WORKER_TIMEOUT_MS = 750;

  function createRegexSearchWorker(query, caseSensitive, sequence) {
    if (typeof Worker !== 'function') throw new Error('Regex Worker is unavailable in this WebView');
    const operation = contentSearchOperation;
    const localUrl = new URL('regex-worker.js', document.baseURI);
    let worker;
    let objectUrl = null;
    try {
      if (localUrl.protocol === 'file:') {
        // Chromium/WebView2 treats file: documents as an opaque origin. A
        // blob: created by this document has the same origin, unlike file:.
        const source = globalThis.HomeRegexWorkerSource;
        if (typeof source !== 'string' || typeof URL.createObjectURL !== 'function') {
          throw new Error('Local Regex worker program is unavailable');
        }
        objectUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
        worker = new Worker(objectUrl);
      } else {
        worker = new Worker(localUrl);
      }
    } catch (cause) {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      const error = new Error('Regex Worker could not be loaded in this WebView');
      error.code = 'regex_worker_unavailable';
      error.cause = cause;
      throw error;
    }
    let nextId = 0;
    let pending = null;
    let stopped = false;
    const owner = {
      cancel(reason = 'Regex search cancelled') {
        if (stopped) return;
        stopped = true;
        try { worker.terminate(); } finally {
          if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
          operation.workers.delete(owner);
        }
        if (pending) {
          clearTimeout(pending.timer);
          const reject = pending.reject;
          pending = null;
          reject(new Error(reason));
        }
      },
      call(type, values, timeout = REGEX_WORKER_TIMEOUT_MS) {
        if (stopped || !isCurrentContentSearch(sequence)) return Promise.reject(new Error('Regex search cancelled'));
        if (pending) return Promise.reject(new Error('Regex worker already has an active request'));
        const id = ++nextId;
        return new Promise((resolve, reject) => {
          pending = { id, resolve, reject, timer: setTimeout(() => owner.cancel('Regex exceeded its execution time budget'), timeout) };
          try { worker.postMessage({ id, type, ...values }); }
          catch (error) { owner.cancel(String(error?.message || error)); }
        });
      }
    };
    worker.onmessage = ({ data }) => {
      if (!pending || data?.id !== pending.id) return;
      const request = pending;
      pending = null;
      clearTimeout(request.timer);
      if (data.error) request.reject(new Error(data.error));
      else request.resolve(data.result);
    };
    worker.onerror = (event) => { event.preventDefault?.(); owner.cancel('Regex Worker could not be loaded in this WebView'); };
    operation.workers.add(owner);
    owner.ready = owner.call('init', { pattern: query, caseSensitive }, 3000);
    return owner;
  }

  function regexCandidateWords(pattern) {
    // This is only a bounded candidate hint, never a proof that every Regex
    // match contains an anchor. The UI always identifies this route as partial.
    const withoutClasses = pattern.replace(/\\.|\[[^\]]*\]/gu, ' ');
    const words = withoutClasses.match(/[א-תA-Za-z0-9]{2,}/gu) || [];
    const ignored = new Set(['bd', 'd', 's', 'w', 'p', 'k', 't', 'r', 'n', 'f', 'v', 'x', 'u']);
    return [...new Set(words.filter((word) => !ignored.has(word.toLowerCase())))].sort((a, b) => b.length - a.length).slice(0, 30);
  }

  async function runRegexFullScanInSelectedBooks(query, worker, settings, sequence, started, resolvedCard = null, progress = {}) {
    const selectedCard = settings.scope.cardId ? (resolvedCard?.id === settings.scope.cardId ? resolvedCard : cards.find((card) => String(card.id) === String(settings.scope.cardId))) : null;
    const selectedBooks = selectedCard ? selectedCard.books : settings.scope.books;
    if (!Array.isArray(selectedBooks) || !selectedBooks.length) return null;
    // Different scope types combine with AND in the host. A direct book-content
    // read cannot verify author/category/era/base/facet/negative constraints.
    if (settings.scope.authors?.length || settings.scope.categories?.length || settings.scope.eras?.length ||
        settings.scope.baseBooksOnly || String(settings.facets || '').trim() ||
        (settings.mode === 'advanced' && String(settings.negativeQuery || '').trim())) return null;
    if (!progress.books) {
      const editions = new Set();
      progress.books = selectedBooks.filter(book => {
        const uid = String(book.bookUid || '').trim();
        const id = numericBookId(book.id);
        const key = uid ? 'uid:' + uid : id !== null && book.source && book.type
          ? JSON.stringify([book.source, book.type, id]) : null;
        if (!key) return true;
        if (editions.has(key)) return false;
        editions.add(key);
        return true;
      });
      Object.assign(progress, { cursor: 0, skipped: 0, found: new Map(), capped: false });
    }
    const { found, books } = progress;
    let totalChars = 0;
    const stop = Math.min(books.length, progress.cursor + REGEX_MAX_BOOKS);
    for (; progress.cursor < stop; progress.cursor++) {
      if (!isCurrentContentSearch(sequence)) return null;
      if (found.size >= REGEX_MAX_RESULTS || totalChars >= REGEX_MAX_TOTAL_CHARS ||
          Date.now() - started >= REGEX_TOTAL_BUDGET_MS) break;
      const book = books[progress.cursor];
      const identity = {
        ...(book.bookUid ? { bookUid: String(book.bookUid) } : {}),
        ...(numericBookId(book.id) !== null ? { id: numericBookId(book.id) } : {}),
        ...(book.bookId ? { bookId: String(book.bookId) } : {}),
        ...(book.type ? { type: book.type } : {}),
        ...(book.source ? { source: book.source } : {})
      };
      if (!identity.bookUid && identity.id == null && !identity.bookId) { progress.skipped++; continue; }
      const segments = [];
      let length = 0;
      let complete = false;
      while (length < REGEX_MAX_CHARS_PER_BOOK && totalChars < REGEX_MAX_TOTAL_CHARS && Date.now() - started < REGEX_TOTAL_BUDGET_MS) {
        if (!isCurrentContentSearch(sequence)) return null;
        const limit = Math.min(5000, REGEX_MAX_CHARS_PER_BOOK - length, REGEX_MAX_TOTAL_CHARS - totalChars);
        const response = await awaitContentSearchTask(window.Otzaria.call('library.getBookContent', { ...identity, offset: length, limit }), sequence);
        if (!isCurrentContentSearch(sequence)) return null;
        const chunk = unwrapHostResponse(response);
        if (typeof chunk !== 'string') throw new Error('library.getBookContent did not return text');
        if (chunk.length > limit) throw new Error('library.getBookContent exceeded the requested text budget');
        segments.push(chunk);
        length += chunk.length;
        totalChars += chunk.length;
        if (chunk.length < limit) { complete = true; break; }
      }
      // A full final chunk does not distinguish EOF from a longer book.
      // Probe a single character without appending it to the worker input.
      if (!complete && length === REGEX_MAX_CHARS_PER_BOOK) {
        if (totalChars >= REGEX_MAX_TOTAL_CHARS || Date.now() - started >= REGEX_TOTAL_BUDGET_MS) break;
        const extra = unwrapHostResponse(await awaitContentSearchTask(window.Otzaria.call(
          'library.getBookContent', { ...identity, offset: length, limit: 1 }), sequence));
        if (!isCurrentContentSearch(sequence)) return null;
        if (typeof extra !== 'string' || extra.length > 1) throw Error('Invalid end-of-book response');
        totalChars += extra.length;
        complete = extra.length === 0;
      }
      // Arbitrary Regex cannot safely treat a cut prefix as an entire book:
      // $, lookahead and cross-boundary matches would have different semantics.
      // Skip incomplete books instead of reporting speculative false matches.
      if (!complete) {
        // A fresh batch can finish a book cut by the shared budget. A book
        // exceeding its own hard limit can never be passed to the matcher.
        if (length < REGEX_MAX_CHARS_PER_BOOK) break;
        progress.skipped++;
        continue;
      }
      const result = await worker.call('scan', { text: segments.join(''), limit: REGEX_MAX_RESULTS - found.size });
      if (!isCurrentContentSearch(sequence)) return null;
      progress.capped ||= result.truncated;
      for (const match of result.matches) {
        const row = {
          ...identity, book: String(book.title || book.bookId || 'ספר'),
          bookId: String(book.bookId || book.title || ''), reference: `שורה ${match.index + 1}`,
          index: match.index, text: match.text, highlightQuery: match.match, openSearchQuery: match.match,
          continuesToNextLine: match.continuesToNextLine === true,
          matchEndIndex: match.endIndex,
          matchOffset: match.offset
        };
        // Keep distinct matches at different offsets on a single line while
        // removing repeats from a repeated book identity in the selected scope.
        found.set(`${contentSearchResultKey(row)}:${match.offset}`, row);
      }
    }
    const remaining = books.length - progress.cursor;
    return { found: [...found.values()], truncated: !!(remaining || progress.skipped || progress.capped),
      skippedBooks: progress.skipped, scanned: progress.cursor - progress.skipped, remaining };

  }

  function regexExpression(query) {
    // Accept the same /…/ notation used by the Otzaria search tab, as well
    // as a bare expression when the explicit Regex switch is on.
    return query.length > 2 && query.startsWith('/') && query.endsWith('/')
      ? query.slice(1, -1) : query;
  }

  function nativeRegexPayload(query, settings) {
    const expression = query;
    const wrapped = `/${expression}/`;
    // The native index is not a general JavaScript Regex evaluator. Preserve
    // explicit case-sensitive searches and JS lookarounds/backreferences
    // in the local worker. Indexed Regex also supports selected books.
    if (settings.regexCaseSensitive ||
        wrapped.length > 300 || !expression ||
        /[A-Za-z]/.test(expression.replace(/\\[sdwSDWnrtbfv]/g, '')) ||
        /\(\?(?:[=!]|<[=!])|\\[1-9]/.test(expression) ||
        (settings.mode === 'advanced' && settings.negativeQuery)) return null;
    const base = contentSearchPayload(query);
    const payload = { query: wrapped, regex: true, mode: 'exact', order: 'catalogue',
      limit: base.limit, offset: 0 };
    // The host rejects non-Regex options, including grouping; retain only
    // the documented scope/count fields rather than leaking advanced options.
    for (const key of ['facets', 'categories', 'books', 'authors', 'eras', 'baseBooksOnly', 'includeBookCounts']) {
      if (key in base) payload[key] = base[key];
    }
    return payload;
  }

  function isNativeRegexUnsupported(error) {
    const details = String(error?.message || error?.error || error || '');
    return /(?:unknown (?:parameter|argument)|unsupported|not supported|unrecognized)[^\n]*regex|regex[^\n]*(?:unsupported|not supported|unknown|invalid)|valid \/…\/ regex|invalid (?:regex|regular expression)/i.test(details);
  }

  async function showRegexBatch(operation) {
    const { books, found, skipped, cursor, capped } = operation.scan;
    if (!books || !isCurrentContentSearch(operation.sequence)) return;
    const remaining = books.length - cursor;
    const notice = [t('נסרקו') + ' ' + (cursor - skipped) + '/' + books.length,
      t('נותרו') + ' ' + remaining, t('דולגו') + ' ' + skipped];
    if (skipped) notice.push(t('ספרים חסרי זיהוי או מעל מגבלת הגודל לא נסרקו.'));
    if (capped || (remaining && found.size >= REGEX_MAX_RESULTS)) notice.push(t('הסריקה הגיעה למגבלת התוצאות.'));
    // The local result set grew. Its previous page fingerprints belong to
    // the shorter scan, not to a competing index revision.
    operation.pages.clear();
    operation.fingerprints.clear();
    operation.expectedTotal = null;
    operation.pageComplete = false;
    await presentLocalContentResults([...found.values()], operation.sequence, {
      truncated: !!(remaining || skipped || capped), notice: notice.join(' · ')
    });
    if (isCurrentContentSearch(operation.sequence)) {
      searchUI('scan-more').classList.toggle('hidden', !remaining || found.size >= REGEX_MAX_RESULTS);
    }
  }

  async function continueRegexScan() {
    const op = contentSearchOperation;
    if (!op?.scan || !isCurrentContentSearch(op.sequence) || op.scanning || contentSearchLoadingMore) return;
    if (contentSearchInput.value.trim() !== op.inputQuery || op.scan.settings !== JSON.stringify(readContentSettingsFromForm())) {
      searchUI('scan-more').classList.add('hidden');
      return;
    }
    op.scanning = true;
    searchUI('scan-more').classList.add('hidden');
    contentSearchResults.setAttribute('aria-busy', 'true');
    updateResultTools();
    try {
      await runRegexContentSearch(op.inputQuery, op.sequence, true);
    } finally {
      op.scanning = false;
      if (isCurrentContentSearch(op.sequence)) {
        contentSearchResults.setAttribute('aria-busy', 'false');
        updateContentSearchPagination();
      }
    }
  }

  async function runRegexContentSearch(query, sequence, resume = false) {
    const settings = readContentSettingsFromForm();
    query = regexExpression(query);
    if (query.length > 2000) {
      contentSearchStatus.textContent = 'ביטוי Regex ארוך מדי (עד 2,000 תווים).';
      return true;
    }
    const operation = contentSearchOperation;
    const native = !resume && nativeRegexPayload(query, settings);
    if (native) {
      const payload = freezeContentSearchPayload(native);
      contentSearchBasePayload = payload;
      operation.basePayload = payload;
      try {
        await fetchContentSearchPage(0, sequence);
        if (!isCurrentContentSearch(sequence)) return true;
        operation.notice = t('Regex במנוע של אוצריא');
        contentSearchStatus.textContent = [
          operation.pageResults.length ? contentSearchSummaryText() : t(contentSearchMeta.truncated
            ? 'לא אותרו תוצאות בחלק שנסרק; החיפוש חלקי.' : 'לא נמצאו תוצאות בתוכן הספרים.'),
          operation.notice
        ].join(' · ');
        return true;
      } catch (error) {
        if (!isCurrentContentSearch(sequence)) return true;
        // Retry only an explicit dialect/feature rejection before any hits.
        // A valid zero-result response or a transient failure is not proof
        // that the API is unsupported.
        if (operation.pageResults.length || !isNativeRegexUnsupported(error)) throw error;
        contentSearchBasePayload = null;
        operation.basePayload = null;
        operation.notice = '';
        operation.pages.clear();
        operation.fingerprints.clear();
        operation.expectedTotal = null;
        operation.expectedIndexVersion = null;
        resetContentSearchMeta();
        prepareContentSearchPage(0, contentSearchMeta);
      }
    }
    let worker;
    const started = Date.now();
    const deadline = setTimeout(() => {
      if (!isCurrentContentSearch(sequence)) return;
      if (operation.scan?.books) {
        // Settle only this batch. An RPC that arrives late cannot advance
        // the cursor or publish into a subsequent continuation.
        operation.scan.expired = true;
        for (const cancel of [...operation.cancelWaiters]) cancel();
        worker?.cancel();
        return;
      }
      void cancelActiveContentSearch();
      contentSearchStatus.textContent = 'חיפוש Regex הופסק לאחר 20 שניות. אפשר לצמצם את ההיקף או לפתוח את החיפוש באוצריא.';
    }, REGEX_TOTAL_BUDGET_MS);
    operation.timers.add(deadline);
    try {
      worker = createRegexSearchWorker(query, settings.regexCaseSensitive, sequence);
      await worker.ready;
      if (!isCurrentContentSearch(sequence)) return true;
      operation.scan ||= { settings: JSON.stringify(settings) };
      operation.scan.expired = false;
      const scanned = await runRegexFullScanInSelectedBooks(query, worker, settings, sequence, started,
        operation.cardScope, operation.scan);
      if (!isCurrentContentSearch(sequence)) return true;
      if (scanned !== null) {
        await showRegexBatch(operation);
        return true;
      }
      const anchors = regexCandidateWords(query);
      if (!anchors.length) {
        contentSearchStatus.textContent = 'לסריקת Regex ללא מילה מילולית, בחר ספרים בלי מסננים נוספים, או פתח את החיפוש באוצריא.';
        return true;
      }
      const base = contentSearchPayload(query);
      base.query = anchors.join(' ');
      base.grouping = 'none';
      base.mode = 'advanced';
      base.wordMatchMode = 'anyWord';
      for (const key of ['proximityScope', 'wordMatchCount', 'wordOptions', 'alternativeWords', 'customSpacing']) delete base[key];
      base.options = { 'חלק ממילה': true };
      const matches = new Map();
      const maxCandidates = Math.min(REGEX_MAX_CANDIDATES, contentSearchCapabilities.maxResultWindow);
      for (let offset = 0; offset < maxCandidates && matches.size < REGEX_MAX_RESULTS; ) {
        if (!isCurrentContentSearch(sequence)) return true;
        if (Date.now() - started >= REGEX_TOTAL_BUDGET_MS) break;
        const limit = Math.min(200, contentSearchCapabilities.maxLimit, maxCandidates - offset);
        const payload = freezeContentSearchPayload({ ...base, limit, offset });
        const page = await collectSearchQueryPage(payload, sequence);
        if (!isCurrentContentSearch(sequence)) return true;
        const texts = page.results.map((result) => stripSearchDisplayMarkup(result.text || ''));
        if (texts.reduce((size, text) => size + text.length, 0) > REGEX_MAX_TOTAL_CHARS) throw new Error('Regex candidate text exceeded its budget');
        const filtered = await worker.call('filter', { texts });
        if (!isCurrentContentSearch(sequence)) return true;
        for (const match of filtered) {
          const result = page.results[match.index];
          const key = contentSearchResultKey(result);
          if (!matches.has(key)) matches.set(key, { ...result, highlightQuery: match.match, openSearchQuery: match.match, openSearchPayload: payload });
          if (matches.size >= REGEX_MAX_RESULTS) break;
        }
        if (page.results.length < limit || (page.meta.total !== null && offset + limit >= page.meta.total)) break;
        offset += limit;
      }
      await presentLocalContentResults([...matches.values()], sequence, {
        truncated: true,
        notice: 'בדיקת Regex חלקית בקטעי תוצאות מאונדקסים (עד 2,000 מועמדים). לסריקת ספר שלם בחר ספרים; לחיפוש בספרייה פתח את החיפוש באוצריא.'
      });
    } catch (error) {
      if (!isCurrentContentSearch(sequence)) return true;
      if (operation.scan?.expired) {
        await showRegexBatch(operation);
        return true;
      }
      if (operation.scan?.books && operation.scan.cursor < operation.scan.books.length) searchUI('scan-more').classList.remove('hidden');
      const details = String(error?.message || error);
      const message = /time budget/.test(details) ? 'הביטוי חרג ממגבלת זמן החישוב'
        : /Worker.*(?:unavailable|could not)/.test(details) ? 'חיפוש Regex אינו זמין בתצוגה זו'
        : details;
      contentSearchStatus.textContent = `${t('חיפוש Regex הופסק:')} ${t(message)}. ${t('אפשר לפתוח את החיפוש באוצריא.')}`;
    } finally {
      clearTimeout(deadline);
      operation.timers.delete(deadline);
      worker?.cancel();
    }
    return true;
  }

  async function runContentSearch() {
    const query = contentSearchInput.value.trim();
    const operation = newContentSearchOperation(query);
    const sequence = operation.sequence;
    contentSearchEffectiveQuery = query;
    contentSearchBasePayload = null;
    resetContentSearchMeta();
    prepareContentSearchPage(0, contentSearchMeta);
    contentSearchResults.setAttribute('aria-busy', String(Boolean(query)));
    updateResultTools();
    if (!query) { contentSearchStatus.textContent = ''; return; }
    contentSearchStatus.textContent = 'מחפש בתוכן הספרים…';
    try {
      await ensureContentSearchReady();
      if (!isCurrentContentSearch(sequence)) return;
      operation.pageSize = Math.min(CONTENT_PAGE_MAX_ROWS, contentSearchCapabilities.maxLimit, readContentSettingsFromForm().limit);
      // Loading optional history does not delay the first search result.
      void ensureContentSearchHistoryReady().then(() => {
        if (isCurrentContentSearch(sequence)) rememberContentSearch(query);
      });
      void saveContentSearchSettings();
      operation.cardScope = await refreshSelectedCardScopeIdentity(sequence);
      if (!isCurrentContentSearch(sequence)) return;
      if (contentRegexEnabled.checked) { await runRegexContentSearch(query, sequence); return; }
      if (contentAnyOrder.checked && await runAnyOrderContentSearch(query, sequence)) return;
      if (!isCurrentContentSearch(sequence)) return;
      contentSearchBasePayload = freezeContentSearchPayload(contentSearchPayload(query));
      operation.basePayload = contentSearchBasePayload;
      await fetchContentSearchPage(0, sequence);
      if (!isCurrentContentSearch(sequence)) return;
      // Only correct a genuinely empty, complete result model.
      if (!operation.pageResults.length && !contentSearchMeta.truncated) {
        const correctedQuery = englishKeyboardToHebrew(query);
        if (correctedQuery && correctedQuery !== query) {
          await runCorrectedContentSearch(correctedQuery, sequence);
          if (!isCurrentContentSearch(sequence)) return;
          if (operation.pageResults.length) {
            contentSearchStatus.textContent = `נמצאו תוצאות לפי „${correctedQuery}”. · ${contentSearchSummaryText()}`;
            return;
          }
        }
      }
      if (!operation.pageResults.length) contentSearchStatus.textContent = contentSearchMeta.truncated
        ? 'לא אותרו תוצאות בחלק שנסרק; החיפוש חלקי.' : (contentSearchHasScope(readContentSettingsFromForm())
          ? 'לא נמצאו תוצאות בהיקף שנבחר. אפשר לנסות חיפוש רגיל ללא סינון.' : 'לא נמצאו תוצאות בתוכן הספרים.');
    } catch (error) {
      if (!isCurrentContentSearch(sequence)) return;
      const partialCount = operation.pageResults.length;
      if (partialCount) await waitForContentSearchRender(sequence);
      if (!isCurrentContentSearch(sequence)) return;
      contentSearchMeta.truncated = partialCount > 0;
      contentSearchStatus.textContent = partialCount
        ? `התקבלו ${partialCount} תוצאות חלקיות; החיפוש הופסק לפני השלמתו.`
        : `${t('החיפוש נכשל. אפשר לנסות שוב או לפתוח את החיפוש באוצריא.')} ${String(error?.message || error).slice(0, 250)}`;
      console.warn('[home-page] Content search failed', error);
    } finally {
      if (sequence === contentSearchSequence) {
        contentSearchResults.setAttribute('aria-busy', 'false');
        updateContentSearchPagination();
      }
    }
  }

  async function resumeContentSearchPresentation() {
    const operation = contentSearchOperation;
    if (!operation?.cancelled || pluginSuspended || document.visibilityState === 'hidden' ||
        contentSearchInput.value.trim() !== operation.inputQuery) return;
    const rows = operation.pageResults;
    const complete = operation.pageComplete;
    const scrollTop = contentSearchResults.scrollTop;
    const activeIndex = activeContentResultIndex;
    operation.sequence = contentSearchSequence;
    operation.cancelled = false;
    const sequence = operation.sequence;
    prepareContentSearchPage(operation.pageOffset, contentSearchMeta);
    queueContentSearchResults(rows, sequence, null);
    operation.pageComplete = complete;
    await waitForContentSearchRender(sequence);
    if (!isCurrentContentSearch(sequence)) return;
    activeContentResultIndex = syncComboboxActiveOption(contentSearchInput, contentSearchResults, activeIndex, 'content-result-option');
    contentSearchResults.scrollTop = scrollTop;
    if (complete) renderContentSearchMeta();
    else if (rows.length) contentSearchStatus.textContent = 'החיפוש הושהה והתוצאות חלקיות. הקש Enter לחיפוש מחדש.';
    updateContentSearchPagination();
  }

  async function navigateContentSearchPage(direction) {
    const operation = contentSearchOperation;
    if (!operation || operation.counting || contentSearchLoadingMore || pluginSuspended || document.visibilityState === 'hidden' ||
        contentSearchInput.value.trim() !== operation.inputQuery) return;
    if (direction > 0 && !contentSearchCanLoadNext()) return;
    const offset = Math.max(0, operation.pageOffset + direction * operation.pageSize);
    if (offset === operation.pageOffset) return;
    // Returning from the reader keeps results/scroll position. A deliberate
    // new page request may resume this immutable search after suspension.
    if (operation.cancelled) {
      operation.sequence = contentSearchSequence;
      operation.cancelled = false;
    }
    const sequence = operation.sequence;
    const previous = {
      offset: operation.pageOffset, rows: operation.pageResults, meta: contentSearchMeta,
      complete: operation.pageComplete, scrollTop: contentSearchResults.scrollTop, activeIndex: activeContentResultIndex
    };
    const restorePreviousPage = async () => {
      if (!isCurrentContentSearch(sequence)) return;
      prepareContentSearchPage(previous.offset, previous.meta);
      queueContentSearchResults(previous.rows, sequence, null);
      operation.pageComplete = previous.complete;
      await waitForContentSearchRender(sequence);
      if (!isCurrentContentSearch(sequence)) return;
      activeContentResultIndex = syncComboboxActiveOption(contentSearchInput, contentSearchResults, previous.activeIndex, 'content-result-option');
      contentSearchResults.scrollTop = previous.scrollTop;
    };
    contentSearchLoadingMore = true;
    contentSearchResults.setAttribute('aria-busy', 'true');
    updateContentSearchPagination();
    try {
      await fetchContentSearchPage(offset, sequence);
      if (isCurrentContentSearch(sequence) && operation.notice) {
        contentSearchStatus.textContent = `${contentSearchSummaryText()} · ${operation.notice}`;
      }
    } catch (error) {
      if (!isCurrentContentSearch(sequence)) return;
      if (error?.code === 'search_index_changed') {
        operation.pages.clear(); operation.fingerprints.clear();
        operation.expectedTotal = null; operation.expectedIndexVersion = null;
        try {
          await fetchContentSearchPage(0, sequence);
          if (isCurrentContentSearch(sequence)) contentSearchStatus.textContent = `הספרייה השתנתה; התוצאות רועננו מהעמוד הראשון. · ${contentSearchSummaryText()}`;
        } catch (restartError) {
          await restorePreviousPage();
          if (!isCurrentContentSearch(sequence)) return;
          operation.pageComplete = false;
          contentSearchStatus.textContent = 'הספרייה השתנתה והרענון נכשל. התוצאות המוצגות ישנות; הקש Enter לחיפוש מחדש.';
          console.warn('[home-page] Search index restart failed', restartError);
        }
      } else {
        await restorePreviousPage();
        if (!isCurrentContentSearch(sequence)) return;
        contentSearchStatus.textContent = 'טעינת העמוד נכשלה. אפשר לנסות שוב.';
        console.warn('[home-page] Content page failed', error);
      }
    } finally {
      if (sequence === contentSearchSequence) {
        contentSearchLoadingMore = false;
        contentSearchResults.setAttribute('aria-busy', 'false');
        updateContentSearchPagination();
      }
    }
  }

  function loadMoreContentSearchResults() { return navigateContentSearchPage(1); }

  function makeCardId() {
    return `card-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function cloneData(value) {
    if (typeof structuredClone === 'function') return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }

  function unwrapHostResponse(response) {
    if (response?.success === false) {
      const source = response.error || {};
      const error = new Error(source.message || 'הפעולה נכשלה');
      error.code = source.code;
      error.category = source.category;
      error.retryable = source.retryable === true;
      error.schemaVersion = source.schemaVersion;
      error.apiError = source;
      throw error;
    }
    return response?.success === true ? response.data : response;
  }

  const HOME_SETTINGS_KEY = 'home_page_preferences_v1';
  const homeSettingsDefaults = Object.freeze({
    newHome: true, closeHome: true, nativeSearch: false, showAll: true, storeIcons: false
  });
  let homeSettings = homeSettingsDefaults;
  let homeSettingsLoad = null;
  let homeSettingsReady = false;
  let homeSettingsSaving = false;
  let supportsNewHome = true;
  const settingsDialog = document.getElementById('homeSettingsDialog');
  const settingsTrigger = document.getElementById('home-settings');
  const newHomeButton = document.getElementById('open-new-home');
  const settingsStatus = document.getElementById('homeSettingsStatus');

  function showHomeSettingsStatus(message = 'השינויים נשמרים אוטומטית', error = false) {
    settingsStatus.textContent = t(message);
    settingsStatus.classList.toggle('error', error);
  }

  // This override is local to the running host. Never write it to preferences.
  let toolIconsUnavailable = false;

  function useStoreIcons() {
    return toolIconsUnavailable || homeSettings.storeIcons;
  }

  function syncHomeSettingsControls() {
    const network = grantedPermissions.has('network.access');
    for (const control of settingsDialog.querySelectorAll('input[role="switch"]')) {
      const unsupported = control.name === 'newHome' && !supportsNewHome;
      const store = control.name === 'storeIcons';
      control.checked = store ? useStoreIcons() : !unsupported && homeSettings[control.name];
      control.disabled = !homeSettingsReady || unsupported ||
        (store && (toolIconsUnavailable || (!network && !control.checked)));
    }
    document.getElementById('home-new-hint').textContent = t(supportsNewHome
      ? 'בכיבוי, הפלוס של אוצריא יחזור לדף הבית הפתוח.'
      : 'פתיחת כמה דפי בית זמינה מאוצריא 0.9.99.');
    const storeRow = document.getElementById('home-store-row');
    const reason = document.getElementById('home-store-reason');
    storeRow.classList.toggle('store-forced', toolIconsUnavailable);
    reason.hidden = !toolIconsUnavailable;
    if (toolIconsUnavailable) {
      reason.textContent = t('סמלי התוספים הרגילים אינם זמינים');
      storeRow.dataset.tooltip = reason.textContent;
    } else {
      reason.textContent = '';
      storeRow.removeAttribute('data-tooltip');
    }
    document.getElementById('home-store-hint').textContent = t(!network
      ? 'יש לאפשר לתוסף גישה לרשת באוצריא כדי לטעון את סמלי החנות.'
      : 'סמלים שמורים יוצגו גם ללא חיבור ויתעדכנו כשיש תמונה חדשה.');
  }

  function applyHomeSettings(value) {
    const previous = homeSettings;
    homeSettings = value;
    homeSettingsReady = true;
    newHomeButton.classList.toggle('hidden', !supportsNewHome || !value.newHome);
    if (previous.showAll !== value.showAll) {
      if (value.showAll) {
        if (document.querySelector('.plugin-actions-menu')) closeCardActionsMenus();
        if (hiddenPluginsDialog.open) closeHiddenPluginsDialog();
      }
      applyHiddenPluginVisibility();
    }
    syncHomeSettingsControls();
    if (!toolIconsUnavailable && previous.storeIcons !== value.storeIcons) void refreshStoreConnectivity();
  }

  async function readHomeSettings() {
    const data = unwrapHostResponse(await window.Otzaria.call('storage.get', { key: HOME_SETTINGS_KEY }));
    if (data != null && (typeof data !== 'object' || Array.isArray(data))) throw new Error('Invalid home settings');
    const settings = { ...homeSettingsDefaults };
    for (const key of Object.keys(settings)) {
      if (typeof data?.[key] === 'boolean') settings[key] = data[key];
    }
    return settings;
  }

  function refreshHomeSettings() {
    if (homeSettingsLoad) return homeSettingsLoad;
    const request = readHomeSettings().then(settings => {
      applyHomeSettings(settings);
      showHomeSettingsStatus();
    }).catch(() => {
      showHomeSettingsStatus('טעינת ההגדרות נכשלה. יש לפתוח את ההגדרות מחדש.', true);
      syncHomeSettingsControls();
    }).finally(() => {
      if (homeSettingsLoad === request) homeSettingsLoad = null;
    });
    homeSettingsLoad = request;
    return request;
  }

  // Only transmit an invalidation signal. The plugin's SDK storage is the
  // source of truth even in WebViews without shared localStorage.
  function notifyHomeTabs(key) {
    try { localStorage.setItem(key + ':changed', Date.now() + '-' + Math.random()); }
    catch { /* Suspended or isolated WebViews read again on activation. */ }
  }

  let registrationSequence = 0;
  const retryRegistration = document.getElementById('home-registration-retry');
  retryRegistration.addEventListener('click', () => void registerHomeNewTabPage());

  async function registerHomeNewTabPage() {
    const sequence = ++registrationSequence;
    const options = { enabled:true };
    if (homeSettingsReady && supportsNewHome) options.newTab = homeSettings.newHome;
    retryRegistration.disabled = true;
    let accepted = false;
    try {
      accepted = unwrapHostResponse(await window.Otzaria.call('plugin.setNewTabPage', options)) === true;
    } catch (error) {
      console.warn('[home-page] Could not register as the native new-tab page', error);
    }
    if (sequence !== registrationSequence) return;
    retryRegistration.disabled = false;
    const banner = document.getElementById('home-registration');
    const message = t('אוצריא לא אישרה לדף הבית לטפל בלחיצות על הפלוס. ההעדפה לא השתנתה.');
    document.getElementById('home-registration-error').textContent = accepted ? '' : message;
    banner.classList.toggle('hidden', accepted);
    if (accepted) {
      const previous = document.querySelector('#plugin-action-snack[data-kind="registration"]');
      if (previous) {
        clearTimeout(pluginSnackTimer);
        previous.classList.remove('visible');
        previous.replaceChildren();
      }
    } else if (!settingsDialog.open) showPluginSnack(message,'registration');
  }

  async function saveHomeSetting(name, checked) {
    if (homeSettingsSaving || !homeSettingsReady || !Object.hasOwn(homeSettingsDefaults, name)) return;
    if (name === 'storeIcons' && toolIconsUnavailable) return;
    homeSettingsSaving = true;
    showHomeSettingsStatus('שומר שינויים…');
    const save = async () => {
      const latest = await readHomeSettings();
      latest[name] = checked;
      const result = unwrapHostResponse(await window.Otzaria.call('storage.set', {
        key: HOME_SETTINGS_KEY, value: latest
      }));
      if (result === false) throw new Error('Home settings write rejected');
      applyHomeSettings(latest);
      if (name === 'newHome') void registerHomeNewTabPage();
      notifyHomeTabs(HOME_SETTINGS_KEY);
    };
    try {
      if (homeSettingsLoad) await homeSettingsLoad;
      if (window.isSecureContext && location.origin !== 'null' && navigator.locks) await navigator.locks.request('book-home:preferences', save);
      else await save();
      showHomeSettingsStatus();
    } catch {
      syncHomeSettingsControls();
      showHomeSettingsStatus('לא ניתן לשמור את השינוי. ההגדרה הקודמת נשמרה.', true);
    } finally {
      homeSettingsSaving = false;
    }
  }

  window.addEventListener('storage', event => {
    if (event.key === HOME_SETTINGS_KEY + ':changed' && !homeSettingsSaving) {
      void Promise.resolve(homeSettingsLoad).then(refreshHomeSettings);
    } else if (event.key === HIDDEN_PLUGIN_KEYS_STORAGE + ':changed' && !hiddenPluginPreferencesSaving) {
      hiddenPluginPreferencesLoaded = false;
      void ensureHiddenPluginPreferences().then(applyHiddenPluginVisibility);
    }
  });

  settingsTrigger.addEventListener('click', () => {
    syncHomeSettingsControls();
    if (!homeSettingsSaving) void refreshHomeSettings();
    settingsDialog.showModal();
  });
  document.getElementById('homeSettingsClose').addEventListener('click', () => settingsDialog.close());
  settingsDialog.addEventListener('close', () => settingsTrigger.focus({ preventScroll: true }));
  settingsDialog.addEventListener('click', event => {
    if (homeSettingsSaving && event.target.closest('label')) event.preventDefault();
  });
  settingsDialog.addEventListener('change', event => {
    const control = event.target;
    if (control.matches('input[role="switch"]:enabled')) void saveHomeSetting(control.name, control.checked);
  });

  // The unmodified host delivers the same event for a newly created primary
  // tab and for focusing an existing primary. Consume the first opening of a
  // fresh document, never a time window. A restored or interacted-with tab
  // is already established. Explicit requests do not pass through this gate.
  let homeFirstOpenPending = true;
  let homeClosePending = false;

  function markHomeInstanceUsed() {
    homeFirstOpenPending = false;
  }

  async function requestNewHomeTab() {
    if (homeSettingsLoad) await homeSettingsLoad;
    if (!supportsNewHome || !homeSettingsReady || !homeSettings.newHome) return false;
    markHomeInstanceUsed();
    try {
      // Start every request immediately. The host may suspend this WebView
      // before its RPC response arrives; waiting on a previous response
      // would prevent subsequent native + requests reaching the host.
      const result = unwrapHostResponse(await window.Otzaria.call('plugin.openSelf', {
        newTab: true, param: { source: 'book-home-new-instance' }
      }));
      if (result !== true) throw new Error('plugin.openSelf returned false');
      return true;
    } catch (error) {
      console.warn('[book-home] New home tab could not be opened', error);
      showPluginSnack(t('לא ניתן לפתוח דף בית נוסף. יש לבדוק את תמיכת גרסת אוצריא במופעים מרובים.'));
      return false;
    }
  }

  function handleHomeNewTabRequest(data) {
    const initial = homeFirstOpenPending;
    markHomeInstanceUsed();
    // A host that created the tab directly has already handled this click.
    if (data?.source !== 'newTabButton' || data.newTabCreated === true || initial) return Promise.resolve(false);
    return requestNewHomeTab();
  }

  async function closeHomeAfterNavigation(targetPluginId = null) {
    if (homeSettingsLoad) await homeSettingsLoad;
    if (!homeSettingsReady || !homeSettings.closeHome || homeClosePending) return false;
    homeClosePending = true;
    try {
      // Never guess using the title or the active tab: several home tabs can
      // exist, and the newly opened reader is already active.
      for (let attempt = 0; attempt < (targetPluginId ? 12 : 1); attempt++) {
        const state = unwrapHostResponse(await window.Otzaria.call('reader.getCurrentState', {}));
        const tabs = Array.isArray(state?.openTabs) ? state.openTabs : [];
        const own = tabs.flatMap((tab, i) => tab?.isSelf === true ? [i] : []);
        if (own.length !== 1) return false;
        if (targetPluginId && !tabs.some(tab => tab?.toolId === targetPluginId && tab.isSelf !== true)) {
          await new Promise(resolve => setTimeout(resolve, 100));
          continue;
        }
        // Never close an editor with a pending draft or save.
        if (!homeSettings.closeHome || homeSettingsSaving || cardEditor.open || activeCardsSave || pendingCardsSave) return false;
        return unwrapHostResponse(await window.Otzaria.call('reader.closeTab', { index: own[0] })) === true;
      }
      return false;
    } catch (error) {
      console.warn('[book-home] Could not close the originating home tab', error);
      return false;
    } finally {
      homeClosePending = false;
    }
  }

  const HOST_RETRY_DELAYS_MS = Object.freeze([80, 220, 500]);

  async function callHostWithRetry(method, params = {}, { retries = 2, isCurrent = () => true } = {}) {
    let lastError = null;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      if (!isCurrent()) throw editorCancelledError();
      try {
        return unwrapHostResponse(await window.Otzaria.call(method, params));
      } catch (error) {
        lastError = error;
        const details = hostErrorDetails(error);
        const retryable = details.retryable ||
          details.code === 'error.rate_limited' ||
          details.code === 'error.timeout';
        if (!retryable || attempt >= retries || !isCurrent()) throw error;
        await new Promise((resolve) =>
          setTimeout(resolve, HOST_RETRY_DELAYS_MS[Math.min(attempt, HOST_RETRY_DELAYS_MS.length - 1)]));
      }
    }
    throw lastError;
  }

  function hostErrorDetails(error) {
    const source = error?.error || error?.apiError || error || {};
    return {
      code: String(source?.code || error?.code || 'error.unknown'),
      message: String(source?.message || error?.message || 'Unknown host error'),
      retryable: source?.retryable === true || error?.retryable === true,
      category: String(source?.category || error?.category || 'unknown')
    };
  }

  function logCardEvent(level, event, details = {}) {
    const logger = console[level] || console.log;
    logger.call(console, CARD_OPEN_LOG_PREFIX, event, details);
  }

  function cardBookIdentityKey(book) {
    const uid = String(book?.bookUid || book?.uid || '').trim();
    if (uid) return `uid:${uid}`;
    const external = normalizeCardExternalIdentity(book?.external);
    if (external) return `external:${external.provider}:${String(external.id)}`;
    const id = numericBookId(book?.id);
    const type = String(book?.type || '').trim();
    const source = String(book?.source || '').trim();
    if (id !== null) return `id:${source || '*'}:${type || '*'}:${id}`;
    const bookId = String(book?.bookId || '').trim();
    if (bookId) return `bookId:${source || '*'}:${type || '*'}:${bookId}`;
    return '';
  }

  function bookResolutionIdentity(book) {
    const external = normalizeCardExternalIdentity(book?.external);
    if (external) return { external };
    const id = numericBookId(book?.id);
    if (id !== null) {
      return {
        id,
        ...(book?.type ? { type: String(book.type) } : {}),
        ...(book?.source ? { source: String(book.source) } : {})
      };
    }
    const bookId = String(book?.bookId || '').trim();
    if (bookId && !book.bookUid) {
      return {
        bookId,
        ...(book?.type ? { type: String(book.type) } : {}),
        ...(book?.source ? { source: String(book.source) } : {})
      };
    }
    return null;
  }

  function mergeCanonicalBookIdentity(book, resolved) {
    if (!resolved || typeof resolved !== 'object') return book;
    const normalized = sanitizeCardBook({
      ...book,
      ...(resolved.id != null ? { id: resolved.id } : {}),
      ...(resolved.bookUid ? { bookUid: resolved.bookUid } : {}),
      ...(resolved.bookId ? { bookId: resolved.bookId } : {}),
      ...(resolved.title ? { title: resolved.title } : {}),
      ...(resolved.type ? { type: resolved.type } : {}),
      ...(resolved.source ? { source: resolved.source } : {}),
      ...(resolved.external ? { external: resolved.external } : {})
    });
    return normalized || book;
  }

  // resolveBooks accepts local identities only. A UID is an invariant to
  // verify on the reply, never a hint for selecting a different edition.
  function matchesBookIdentity(expected, candidate) {
    if (!candidate || typeof candidate !== 'object') return false;
    const uid = String(expected.bookUid || '').trim();
    if (uid && candidate.bookUid !== uid) return false;
    if (expected.type && candidate.type !== expected.type) return false;
    if (expected.source && candidate.source !== expected.source) return false;
    const external = normalizeCardExternalIdentity(expected.external);
    const other = normalizeCardExternalIdentity(candidate.external);
    if (external || other) return Boolean(external && other &&
      external.provider === other.provider && String(external.id) === String(other.id));
    if (uid) return true;
    const id = numericBookId(expected.id);
    if (id !== null && numericBookId(candidate.id) !== id) return false;
    if (expected.bookId && expected.bookId !== (candidate.bookId || candidate.title)) return false;
    return id !== null || Boolean(expected.bookId);
  }

  async function resolveBookBatches(books, isCurrent, parallel = false) {
    const unique = new Map();
    const entries = books.map(book => {
      const identity = bookResolutionIdentity(book);
      const key = JSON.stringify([book.bookUid, identity, book.source, book.type, book.bookId]);
      if (!unique.has(key)) unique.set(key, { book, identity, value: null });
      return unique.get(key);
    });
    const work = [...unique.values()].filter(entry => entry.identity);
    let cursor = 0;
    async function resolveBatch() {
      while (cursor < work.length && isCurrent()) {
        const batch = work.slice(cursor, cursor + CARD_RESOLVE_BATCH_SIZE);
        cursor += CARD_RESOLVE_BATCH_SIZE;
        try {
          const data = unwrapHostResponse(await window.Otzaria.call('library.resolveBooks', {
            items: batch.map(item => item.identity)
          }));
          if (!isCurrent()) break;
          if (!Array.isArray(data) || data.length !== batch.length) continue;
          batch.forEach((entry, index) => {
            if (matchesBookIdentity(entry.book, data[index])) entry.value = data[index];
          });
        } catch (error) {
          if (isCurrent()) console.debug('[book-home] Book batch unavailable', error?.code);
        }
      }
    }
    if (parallel) await Promise.all([resolveBatch(), resolveBatch()]);
    else await resolveBatch();
    return entries.map(entry => entry.value);
  }

  async function resolveCardBooksCanonical(books, { isCurrent = () => true, review = false, parallel = false } = {}) {
    const input = Array.isArray(books) ? books : [];
    const records = await resolveBookBatches(input, isCurrent, parallel);
    const pending = new Map();
    const missing = [];
    let cursor = 0;
    const worker = async () => {
      while (cursor < input.length && isCurrent()) {
        const index = cursor++;
        const book = input[index];
        if (records[index]) continue;
        // Never ask the title-only metadata endpoint to pick an edition.
        const identity = metadataIdentity(book);
        if (identity.bookUid || (identity.id != null && !book.external)) {
          const key = JSON.stringify(identity);
          if (!pending.has(key)) {
            pending.set(key, (async () => {
              try { return unwrapHostResponse(await window.Otzaria.call('library.getBookMetadata', identity)); }
              catch { return null; }
            })());
          }
          const candidate = await pending.get(key);
          if (!isCurrent()) return;
          if (matchesBookIdentity(book, candidate)) records[index] = candidate;
        }
        if (!records[index]) missing.push(index);
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, input.length) }, worker));
    if (!isCurrent()) return input;
    if (missing.length && !review) {
      const titles = missing.sort((a,b) => a-b).slice(0, 5).map(i => input[i].title).join(', ');
      throw new Error(t('לא ניתן לאמת את המהדורה. יש לבדוק את מזהי הספרים בכרטיס.') + ' ' + titles);
    }
    return input.map((book, i) => records[i] ? mergeCanonicalBookIdentity(book, records[i]) : null);
  }

  function sanitizeCardBook(book) {
    if (!book || typeof book !== 'object') return null;
    const title = String(book.title || book.bookId || book.name || book.bookUid || book.uid || '').trim();
    const id = numericBookId(book.id ?? book.currentId);
    const bookUid = String(book.bookUid || book.uid || '').trim();
    const bookId = String(book.bookId || book.currentBookId || book.currentBook || '').trim();
    const external = normalizeCardExternalIdentity(book.external);
    if (!title || title.length > CARD_IDENTITY_TEXT_LIMIT || bookUid.length > CARD_IDENTITY_TEXT_LIMIT || bookId.length > CARD_IDENTITY_TEXT_LIMIT ||
        (book.external != null && !external) ||
        (!bookUid && id === null && !bookId && !external)) return null;
    const rawType = String(book.type ?? book.currentType ?? (external ? 'external' : ''))
      .trim().toLocaleLowerCase('en');
    const type = CARD_BOOK_TYPES.has(rawType)
      ? rawType
      : (external ? 'external' : null);
    if (!type) return null;
    const minimumIndex = type === 'pdf' ? 1 : 0;
    const initialIndex = Number.isFinite(Number(book.index ?? book.currentIndex))
      ? Math.max(minimumIndex, Math.trunc(Number(book.index ?? book.currentIndex)))
      : minimumIndex;
    const positions = (Array.isArray(book.positions) ? book.positions : [{ index: initialIndex }])
      .slice(0, CARD_MAX_POSITIONS_PER_BOOK)
      .map((position) => ({
        index: Number.isSafeInteger(Number(position?.index)) ? Math.max(minimumIndex, Number(position.index)) : minimumIndex,
        ...(String(position?.ref || '').trim() ? { ref: String(position.ref).trim().slice(0, 2000) } : {})
      }));
    const source = String(book.source || '').trim();
    const path = String(book.path || book.sourcePath || '');
    const ref = String(book.ref || book.currentRef || '').trim();
    if (source.length > CARD_IDENTITY_TEXT_LIMIT || path.length > CARD_IDENTITY_TEXT_LIMIT || ref.length > CARD_IDENTITY_TEXT_LIMIT) return null;
    return {
      ...(id !== null ? { id } : {}),
      ...(bookUid ? { bookUid } : {}),
      bookId: bookId || title,
      title,
      type,
      index: positions[0]?.index ?? minimumIndex,
      positionMode: book.positionMode === 'last' ? 'last' : 'fixed',
      positions: positions.length ? positions : [{ index: minimumIndex }],
      ...(source ? { source } : {}),
      ...(path ? { path } : {}),
      ...(ref ? { ref } : {}),
      ...(external ? { external } : {})
    };
  }

  function normalizeCardExternalIdentity(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const provider = String(value.provider || '').trim().toLocaleLowerCase('en');
    if (!['hebrewbooks', 'otzar'].includes(provider)) return null;
    let id = value.id;
    if (typeof id === 'string') {
      id = id.trim();
      if (!id || id.length > 2000) return null;
      if (/^-?\d+$/.test(id)) {
        const parsed = Number(id);
        if (Number.isSafeInteger(parsed)) id = parsed;
      }
    } else if (!Number.isSafeInteger(id)) {
      return null;
    }
    return { provider, id };
  }

  function sanitizeCardLayoutRules(value, bookCount) {
    if (!Array.isArray(value) || bookCount < 1) return [];
    const rules = [];
    const seen = new Set();
    for (const raw of value.slice(0, 100)) {
      if (!raw || typeof raw !== 'object') continue;
      const mode = raw.mode === 'side' ? 'side' : 'large';
      const indexes = Array.isArray(raw.bookIndexes)
        ? [...new Set(raw.bookIndexes.filter((i) => i !== null && i !== '' && typeof i !== 'boolean').map(Number)
            .filter((i) => Number.isInteger(i) && i >= 0 && i < bookCount))]
        : [];
      if (mode === 'side' && indexes.length !== 2) continue;
      if (mode === 'large' && !indexes.length) continue;
      const key = `${mode}:${indexes.join(',')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rules.push({ mode, bookIndexes: indexes });
    }
    return rules;
  }

  function remapCardLayoutRules(rules, oldIndexes, oldBookCount) {
    const mapping = new Map(oldIndexes.map((oldIndex, newIndex) => [oldIndex, newIndex]));
    return sanitizeCardLayoutRules(sanitizeCardLayoutRules(rules, oldBookCount).map((rule) => ({
      ...rule,
      bookIndexes: rule.bookIndexes.map((index) => mapping.get(index)).filter(Number.isInteger)
    })), oldIndexes.length);
  }

  function selectCardBooks(card, selectedIndexes) {
    const indexes = [...new Set(selectedIndexes)].filter((index) =>
      Number.isInteger(index) && index >= 0 && index < card.books.length).sort((a, b) => a - b);
    return {
      ...card,
      books: indexes.map((index) => card.books[index]),
      layoutRules: remapCardLayoutRules(card.layoutRules, indexes, card.books.length)
    };
  }

  function cardLayoutProblem(rules, books) {
    const paired = new Set();
    const large = new Set();
    for (const rule of rules || []) {
      const indexes = rule.bookIndexes || [];
      if (rule.mode === 'side') {
        if (indexes.length !== 2 || new Set(indexes).size !== 2 ||
            indexes.some((index) => !Number.isInteger(index) || !books[index])) {
          return 'בכל קבוצת פתיחה זה לצד זה יש לבחור בדיוק שני ספרים תקינים.';
        }
        if (indexes.some((index) => paired.has(index)) ||
            sameCardBook(books[indexes[0]], books[indexes[1]])) {
          return 'ספר אינו יכול להשתייך לשתי קבוצות פתיחה זה לצד זה, או להיפתח לצד עצמו.';
        }
        indexes.forEach((index) => paired.add(index));
      } else if (rule.mode === 'large') {
        if (!indexes.length) return 'בקבוצת פתיחה בחלונית גדולה יש לבחור לפחות ספר אחד.';
        indexes.forEach((index) => large.add(index));
      }
    }
    if ([...paired].some((index) => large.has(index))) {
      return 'ספר אינו יכול להשתייך גם לקבוצה זה לצד זה וגם לקבוצת חלוניות גדולות.';
    }
    return '';
  }

  function sanitizeCard(value) {
    if (!value || typeof value !== 'object') return null;
    const name = String(value.name || '').trim();
    if (!name || name.length > 80) return null;
    const rawBooks = Array.isArray(value.books) ? value.books : [];
    const normalized = rawBooks.slice(0, CARD_MAX_BOOKS).map(sanitizeCardBook);
    const books = normalized.filter(Boolean);
    const indexes = normalized.flatMap((book, index) => book ? [index] : []);
    const layoutRules = remapCardLayoutRules(value.layoutRules, indexes, rawBooks.length);
    return {
      id: String(value.id || makeCardId()),
      name,
      books,
      conflictDefault: ['ask', 'skip', 'move', 'reopen'].includes(value.conflictDefault)
        ? value.conflictDefault : 'ask',
      hiddenFromHome: value.hiddenFromHome === true,
      layoutRules,
      createdAt: String(value.createdAt || new Date().toISOString()),
      updatedAt: String(value.updatedAt || new Date().toISOString())
    };
  }

  function sanitizeCardWithDiagnostics(value) {
    if (!value || typeof value !== 'object') return { card: null, invalidBooks: 0 };
    const rawBooks = Array.isArray(value.books) ? value.books.slice(0, CARD_MAX_BOOKS) : [];
    const sanitizedBooks = rawBooks.map(sanitizeCardBook).filter(Boolean);
    const card = sanitizeCard(value);
    return {
      card,
      invalidBooks: rawBooks.length - sanitizedBooks.length + rawBooks.reduce((sum, book) =>
        sum + Math.max(0, (book?.positions?.length || 0) - CARD_MAX_POSITIONS_PER_BOOK), 0),
      truncatedBooks: Array.isArray(value.books) ? Math.max(0, value.books.length - CARD_MAX_BOOKS) : 0
    };
  }

  function parseCardsStorageCandidate(value, source) {
    const unwrapped = value && !Array.isArray(value) && value.value != null
      ? value.value
      : value;
    if (Array.isArray(unwrapped)) {
      return { source, cards: unwrapped, schemaVersion: 0, updatedAt: 0 };
    }
    if (!unwrapped || typeof unwrapped !== 'object' || !Array.isArray(unwrapped.cards)) {
      return null;
    }
    const updatedAt = Date.parse(unwrapped.updatedAt || '');
    return {
      source,
      cards: unwrapped.cards,
      schemaVersion: Number(unwrapped.schemaVersion || 0),
      updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0
    };
  }

  // The bridge can round-trip a JSON object in a different field order.
  // Revision checks must still include every field, array order and timestamp.
  function cardStorageKey(value) {
    return JSON.stringify(value, (_, item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
      return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]));
    });
  }

  // Both inputs have already passed the schema checks and normalization.
  // Audit times can be synthesized when opening legacy cards. Deletion records,
  // identifiers, order, books, positions, layout and visibility remain significant.
  function sameCardContent(a, b) {
    const content = value => JSON.stringify(value, (key, item) =>
      key === 'createdAt' || key === 'updatedAt' ? undefined : item);
    return content(a) === content(b);
  }

  // A missing key is safe to initialise. An unreadable key may be the only
  // copy of a newer revision, so it must never trigger repair or a save.
  function readCardCopy(raw, source) {
    if (raw == null) return { source, key: null };
    try {
      const value = source === 'local' ? JSON.parse(raw) : raw;
      const data = value && Object.hasOwn(value, 'value') ? value.value : value;
      if (source === 'sdk' && data == null) return { source, key: null };
      const candidate = parseCardsStorageCandidate(data, source);
      if (!candidate || !Number.isInteger(candidate.schemaVersion) || candidate.schemaVersion < 0) throw Error();
      if (candidate.schemaVersion > CARDS_SCHEMA_VERSION) return { source, problem: 'future' };
      if (data.updatedAt != null && !Number.isFinite(Date.parse(data.updatedAt))) throw Error();
      const trash = data.trash ?? [];
      if (!Array.isArray(trash) || (candidate.schemaVersion === 3 && !Array.isArray(data.trash))) throw Error();
      const clean = (item) => {
        const { card, invalidBooks, truncatedBooks } = sanitizeCardWithDiagnostics(item);
        if (!card || invalidBooks || truncatedBooks || !Array.isArray(item.books) ||
            (item.layoutRules != null && (!Array.isArray(item.layoutRules) ||
              item.layoutRules.length !== card.layoutRules.length)) ||
            item.books.some(book => book.positions != null && (!Array.isArray(book.positions) ||
              book.positions.some(p => !Number.isSafeInteger(p?.index) || p.index < 0)))) throw Error();
        if (cardLayoutProblem(card.layoutRules, card.books) ||
            (candidate.schemaVersion >= 3 && (!item.id || typeof item.id !== 'string' ||
             !['ask','skip','move','reopen'].includes(item.conflictDefault) ||
             item.books.some(book => !['fixed','last'].includes(book.positionMode))))) throw Error();
        return card;
      };
      const active = candidate.cards.map(clean);
      const removed = trash.map(entry => {
        if (typeof entry?.id !== 'string' || !entry.id || !Number.isFinite(Date.parse(entry.deletedAt)) ||
            !Number.isSafeInteger(entry.index) || entry.index < 0) throw Error();
        return { id: entry.id, deletedAt: entry.deletedAt, index: entry.index, card: clean(entry.card) };
      });
      for (const list of [active, removed]) {
        if (new Set(list.map(item => item.id)).size !== list.length) throw Error();
      }
      return { ...candidate, key: cardStorageKey(data), state: { cards: active, trash: removed } };
    } catch {
      return { source, problem: 'corrupt' };
    }
  }

  async function readCardPair() {
    let sdk, local, raw;
    try {
      const response = await window.Otzaria.call('storage.get', { key: CARDS_STORAGE_KEY });
      sdk = readCardCopy(unwrapHostResponse(response), 'sdk');
    } catch { sdk = { problem: 'failed' }; }
    try {
      raw = localStorage.getItem(CARDS_STORAGE_KEY);
      local = readCardCopy(raw, 'local');
    } catch { local = { problem: 'failed' }; }
    const baseline = cardBaseline?.problem ? null : cardBaseline;
    // Older local mirrors are normal in isolated WebViews. Keep the primary's
    // clock separate from the maximum timestamp used for the next write.
    const missing = baseline?.sdkKey ? !sdk.key : baseline?.localKey && !local.key && !sdk.key;
    const backwards = sdk.state && baseline?.sdkKey && sdk.updatedAt < baseline.sdkUpdatedAt &&
      !sameCardContent(sdk.state, baseline.state);
    const matches = sdk.state && local.state &&
      (sdk.key === local.key || sameCardContent(sdk.state, local.state));
    const divergent = sdk.state && local.state && local.updatedAt >= sdk.updatedAt && !matches;
    const selected = !sdk.state || (!matches && local.updatedAt > sdk.updatedAt) ? local : sdk;
    const problem = ['future', 'corrupt', 'failed'].find(code => sdk.problem === code || local.problem === code) ||
      (missing || backwards || divergent ? 'conflict' : null);
    return {
      problem, raw, sdkKey: sdk.key, localKey: local.key, source: selected.source,
      sdkUpdatedAt: sdk.updatedAt, updatedAt: Math.max(sdk.updatedAt || 0, local.updatedAt || 0),
      state: selected.state || { cards: [], trash: [] }, localMatchesSdk: !!matches,
      recovery: divergent && (!backwards || sameCardContent(local.state, baseline.state))
        ? { sdkKey: sdk.key, localKey: local.key, sdk: sdk.state, local: local.state } : null
    };
  }

  async function readCardCopies() {
    // The SDK reply and the synchronous mirror read can straddle a save.
    // Only retry ambiguous reads. Never repair storage during a read.
    let pair = await readCardPair();
    if (pair.problem === 'conflict') {
      await new Promise(resolve => setTimeout(resolve, 80));
      pair = await readCardPair();
    }
    return pair;
  }

  function showCardReadWarning(problem, recovery = null) {
    const review = document.getElementById('review-card-copies');
    review.classList.toggle('hidden', !recovery);
    review.onclick = recovery ? () => reviewCardCopies(recovery) : null;
    const warning = document.getElementById('card-read-warning');
    warning.classList.toggle('hidden', !problem);
    warning.querySelector('span').textContent = t({
      future: 'נתוני הכרטיסים נוצרו בגרסה חדשה יותר. יש לעדכן את התוסף כדי למנוע פגיעה בנתונים.',
      corrupt: 'עותק כרטיסים פגום. המידע חלקי והשמירה נעולה.',
      conflict: recovery ? 'נמצאו שתי גרסאות שונות של הכרטיסים. אפשר לבדוק ולשלב אותן.'
        : 'לא ניתן לאמת את העותק האחרון של הכרטיסים. יש לנסות שוב לפני שמירה או ייצוא.',
      failed: 'קריאת הכרטיסים נכשלה. המידע עשוי להיות חלקי והשמירה נעולה.',
      stale: 'הכרטיסים השתנו בדף בית אחר. יש לרענן לפני השמירה.',
      backup: 'הכרטיסים נשמרו באוצריא. הגיבוי המקומי נכשל.'
    }[problem] || '');
  }

  async function loadCards() {
    const generation = ++cardLoadGeneration;
    const revision = cardsSaveRevision;
    const result = await readCardCopies();
    if (generation !== cardLoadGeneration || revision !== cardsSaveRevision || activeCardsSave) return;
    applyCardCopies(result);
  }

  function applyCardCopies(result) {
    // A temporary failure must not erase the last known primary revision.
    const trusted = cardBaseline && !cardBaseline.problem;
    if (!result.problem || !trusted) cardBaseline = result;
    loadedCardsLocalSnapshot = result.raw;
    cardsFutureStorageBlocked = result.problem === 'future';
    cardsDataQuarantined = !!result.problem;
    if (!result.problem || !trusted) {
      ({ cards, trash: cardTrash } = cloneData(result.state));
    }
    showCardReadWarning(result.problem, result.recovery);
    renderCards();
  }

  function staleCardsError() {
    return Object.assign(new Error(t('הכרטיסים השתנו בדף בית אחר. הטיוטה נשארה בעורך.')),
      { code: 'CARD_SAVE_STALE_INSTANCE' });
  }

  function mergeCardAdditions(base, latest, proposed) {
    // Never merge changes to existing items, reordering, or bin operations.
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    for (const state of [latest, proposed]) {
      if (!same(state.trash, base.trash) || !same(state.cards.slice(0, base.cards.length), base.cards)) {
        throw staleCardsError();
      }
    }
    const ids = new Map(latest.cards.map(card => [card.id, card]));
    for (const card of proposed.cards.slice(base.cards.length)) {
      if (ids.has(card.id) && !same(ids.get(card.id), card)) throw staleCardsError();
      ids.set(card.id, card);
    }
    return { cards: [...ids.values()], trash: latest.trash };
  }

  // Each isolated WebView has separate Web Locks and local storage. Register a
  // unique claim in the plugin's shared SDK namespace before the final read.
  // Only a sole claimant can enter. A later arrival must withdraw even if its
  // key sorts first, since the other writer may already be inside.
  async function withCardWriteClaim(persist) {
    const prefix = CARDS_STORAGE_KEY + ':writer:';
    const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
    const call = async (method, args) => unwrapHostResponse(await window.Otzaria.call(method, args));
    for (let attempt = 0; attempt < 6; attempt++) {
      const started = Date.now();
      const random = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('');
      const key = prefix + started + ':' + random;
      const checkDeadline = () => {
        const age = Date.now() - started;
        if (age < 0 || age > 30000) throw staleCardsError();
      };
      try {
        if (await call('storage.set', { key, value: true }) !== true) throw staleCardsError();
        for (let spin = 0; spin < 4; spin++) {
          const keys = await call('storage.list', {});
          if (!Array.isArray(keys) || !keys.includes(key)) throw staleCardsError();
          const writers = keys.filter(k => typeof k === 'string' && k.startsWith(prefix)).sort();
          checkDeadline();
          if (writers.length === 1) return await persist(checkDeadline);
          // Recover abandoned claims after a crash. Never delete a live
          // writer's key or touch any key outside this private namespace.
          for (const other of writers) {
            const match = /^(\d{13}):[a-f0-9]{32}$/.exec(other.slice(prefix.length));
            if (match && Date.now() - Number(match[1]) > 120000) await call('storage.remove', { key: other });
          }
          if (writers[0] !== key) break;
          await pause(20);
        }
      } finally {
        // A cleanup error must not turn a confirmed save into a failed one.
        try { await call('storage.remove', { key }); } catch { /* expires after a crash */ }
      }
      await pause(35 * (attempt + 1));
    }
    throw staleCardsError();
  }

  function checkCardRecovery(expected, current) {
    if (!current.recovery || expected.sdkKey !== current.sdkKey || expected.localKey !== current.localKey) {
      throw staleCardsError();
    }
  }

  async function persistCardState(state, entry, checkDeadline) {
    const current = await readCardCopies();
    if (entry.recovery) checkCardRecovery(entry.recovery, current);
    else if (!cardBaseline || current.problem || cardBaseline.problem) {
      cardsDataQuarantined = true;
      showCardReadWarning(current.problem || cardBaseline?.problem || 'failed', current.recovery);
      throw staleCardsError();
    }
    const mirrorChanged = current.localKey !== cardBaseline.localKey && !current.localMatchesSdk;
    const changed = !entry.recovery && (mirrorChanged ||
      (current.sdkKey !== cardBaseline.sdkKey && !sameCardContent(current.state, cardBaseline.state)));
    // A changed copy that disappeared, or a local-only change without a
    // corresponding primary, is ambiguous. Keep the draft for review.
    if (changed) {
      if (current.source !== 'sdk' || !current.sdkKey || current.sdkKey === cardBaseline.sdkKey ||
          mirrorChanged) throw staleCardsError();
      if (pendingCardsSave) throw staleCardsError();
      entry.merged = true;
      state = mergeCardAdditions(cardBaseline.state, current.state, state);
    }
    const envelope = { schemaVersion: CARDS_SCHEMA_VERSION,
      updatedAt: new Date(Math.max(Date.now(), current.updatedAt + 1)).toISOString(), ...state };
    const serialized = cardStorageKey(envelope);
    checkDeadline();
    const response = await window.Otzaria.call('storage.set', { key: CARDS_STORAGE_KEY, value: envelope });
    if (unwrapHostResponse(response) !== true) throw new Error('Card storage was not acknowledged');
    const verified = unwrapHostResponse(await window.Otzaria.call('storage.get', { key: CARDS_STORAGE_KEY }));
    if (cardStorageKey(verified?.value ?? verified) !== serialized) throw staleCardsError();
    checkDeadline();
    let localSaved = false;
    try {
      if (localStorage.getItem(CARDS_STORAGE_KEY) === current.raw) {
        localStorage.setItem(CARDS_STORAGE_KEY, serialized);
        localSaved = true;
      }
    } catch { /* The primary acknowledged this revision. Keep its receipt. */ }
    loadedCardsLocalSnapshot = localSaved ? serialized : current.raw;
    cardBaseline = { sdkKey: serialized, localKey: localSaved ? serialized : current.localKey,
      sdkUpdatedAt: Date.parse(envelope.updatedAt), updatedAt: Date.parse(envelope.updatedAt), state };
    if (entry.recovery) cardsDataQuarantined = false;
    showCardReadWarning(localSaved ? '' : 'backup');
    if (entry.publish || changed) {
      ({ cards, trash: cardTrash } = cloneData(state));
      renderCards();
    }
    return { sdkSaved: true, localSaved, revision: entry.revision };
  }

  function saveCards(nextState = null, recovery = null) {
    if (cardsFutureStorageBlocked) {
      return Promise.reject(new Error('Card storage write blocked: newer schema detected'));
    }
    // Capture now, never after waiting for an earlier SDK acknowledgement.
    // Identical requests share a receipt. A third distinct explicit save is
    // rejected instead of discarding a state somebody is waiting to persist.
    if (!cardBaseline || (recovery ? !cardsDataQuarantined : cardsDataQuarantined)) return Promise.reject(staleCardsError());
    if ((nextState && activeCardsSave) || activeCardsSave?.publish || activeCardsSave?.merged) {
      return Promise.reject(Object.assign(new Error(t('שמירה קודמת עדיין מתבצעת. יש להמתין ולנסות שוב.')), { code: 'CARD_SAVE_BUSY' }));
    }
    const serialized = JSON.stringify(nextState || { cards, trash: cardTrash });
    if (pendingCardsSave?.serialized === serialized) return pendingCardsSave.promise;
    if (!pendingCardsSave && activeCardsSave?.serialized === serialized) return activeCardsSave.promise;
    if (pendingCardsSave) {
      const error = new Error('שמירה קודמת עדיין מתבצעת. יש להמתין ולנסות שוב.');
      error.code = 'CARD_SAVE_BUSY';
      error.rollbackAllowed = true;
      return Promise.reject(error);
    }
    const entry = { serialized, recovery, publish: !!nextState, revision: ++cardsSaveRevision };
    entry.promise = new Promise((resolve, reject) => { entry.resolve = resolve; entry.reject = reject; });
    if (activeCardsSave) pendingCardsSave = entry;
    else void writeCardsSnapshot(entry);
    return entry.promise;
  }

  async function writeCardsSnapshot(entry) {
    activeCardsSave = entry;
    const persist = async () => {
      // Fail before publishing any claim if either copy is unreadable.
      const initial = await readCardCopies();
      if (entry.recovery) checkCardRecovery(entry.recovery, initial);
      else if (initial.problem) {
        cardsDataQuarantined = true;
        showCardReadWarning(initial.problem, initial.recovery);
        throw staleCardsError();
      }
      return withCardWriteClaim(check => persistCardState(JSON.parse(entry.serialized), entry, check));
    };
    try {
      // Serialize the revision check and the complete dual-store write on
      // WebViews sharing an origin. The SDK claim covers isolated origins too.
      const locks = window.isSecureContext && window.origin !== 'null' && window.navigator?.locks;
      entry.resolve(await (locks ? locks.request(CARDS_STORAGE_KEY, persist) : persist()));
    } catch (error) {
      // A failed older write must not roll back newer edits held by the next
      // snapshot. Callers retain their draft and can explicitly retry.
      if (error.code === 'CARD_SAVE_STALE_INSTANCE' && !cardsDataQuarantined) showCardReadWarning('stale');
      error.rollbackAllowed = entry.revision === cardsSaveRevision;
      entry.reject(error);
    } finally {
      activeCardsSave = null;
      const next = pendingCardsSave;
      pendingCardsSave = null;
      if (next) void writeCardsSnapshot(next);
    }
  }

  function cardNameWords(name) {
    return String(name || '').trim().split(/\s+/).map((word) =>
      Array.from(word).filter((character) => /[\p{L}\p{N}]/u.test(character))
    ).filter((letters) => letters.length);
  }

  function cardInitial(name, counts) {
    const words = cardNameWords(name);
    const firstLetter = words[0]?.[0] || 'כ';
    const hasFirstLetterCollision = counts ? counts.get(firstLetter) > 1 : cards.filter((card) =>
      (cardNameWords(card.name)[0]?.[0] || 'כ') === firstLetter
    ).length > 1;
    if (!hasFirstLetterCollision) return firstLetter;
    if (words.length > 1) return `${firstLetter}${words[1][0]}`;
    return `${firstLetter}${words[0]?.[1] || ''}`;
  }

  function createCardIcon(name, counts) {
    const icon = cardShortcutIconTemplate.content.firstElementChild.cloneNode(true);
    const initials = cardInitial(name, counts);
    icon.querySelector('.card-initials').textContent = initials;
    if (Array.from(initials).length > 1) icon.classList.add('card-shortcut-icon--pair');
    return icon;
  }

  function createCardShortcut(card, counts) {
    const wrapper = document.createElement('div');
    const button = document.createElement('button');
    const more = document.createElement('button');
    const name = document.createElement('span');
    wrapper.className = 'card-shortcut-wrap';
    button.type = 'button';
    button.className = 'card-shortcut';
    button.dataset.tooltip = `${card.name} · לחיצה כפולה לעריכה`;
    button.setAttribute('aria-label', `פתח את הכרטיס ${card.name}`);
    name.className = 'card-shortcut-name';
    name.setAttribute('data-i18n-skip', 'true');
    name.textContent = card.name;
    button.append(createCardIcon(card.name, counts), name);
    more.type = 'button';
    more.className = 'card-more';
    more.textContent = '⋮';
    more.dataset.tooltip = 'פעולות';
    more.setAttribute('aria-label', `פעולות עבור ${card.name}`);
    more.setAttribute('aria-haspopup', 'menu');
    more.setAttribute('aria-expanded', 'false');
    let openTimer = null;
    button.addEventListener('click', (event) => {
      if (event.detail > 1) return;
      clearTimeout(openTimer);
      if (event.detail === 0) { void openCard(card, button); return; }
      openTimer = setTimeout(() => { void openCard(card, button); }, 220);
    });
    button.addEventListener('dblclick', (event) => {
      event.preventDefault();
      clearTimeout(openTimer);
      openCardEditor(card);
    });
    button.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      openCardActionsMenu(card, more);
    });
    more.addEventListener('click', (event) => {
      event.stopPropagation();
      openCardActionsMenu(card, more);
    });
    wrapper.append(button, more);
    return wrapper;
  }

  function updateShowHiddenCardMenuItem() {
    const hasHiddenCards = cards.some((card) => card.hiddenFromHome === true);
    showHiddenCardMenuItem.classList.toggle('hidden', !hasHiddenCards);
    showHiddenCardMenuItem.disabled = !hasHiddenCards;
    const restore = document.getElementById('restore-card');
    const focused = document.activeElement === restore;
    restore.disabled = cardsDataQuarantined || !cardTrash.length;
    restore.classList.toggle('hidden', restore.disabled);
    if (focused && restore.disabled) focusFirstAddCardMenuItem();
    if (!cardTrash.some(entry => entry.id === undoCardId)) undoCard.classList.add('hidden');
    addCardMenu.querySelector('[data-card-action="backup"]').disabled = cardsDataQuarantined;
  }

  function renderCards() {
    // Keep the + trigger and its currently focused menu item attached.
    for (const child of [...cardShortcuts.children]) if (child !== addCardWrap) child.remove();
    const fragment = document.createDocumentFragment();
    const visibleCards = cards.filter((card) => card.hiddenFromHome !== true);
    const counts = new Map();
    for (const card of cards) {
      const letter = cardNameWords(card.name)[0]?.[0] || 'כ';
      counts.set(letter, (counts.get(letter) || 0) + 1);
    }
    visibleCards.forEach((card) => fragment.append(createCardShortcut(card, counts)));
    cardShortcuts.insertBefore(fragment, addCardWrap);
    addCardButton.disabled = cardsFutureStorageBlocked;
    addCardButton.dataset.tooltip = cardsFutureStorageBlocked
      ? 'הוספת כרטיסים חסומה עד לעדכון התוסף, כדי לא לפגוע בנתונים מגרסה חדשה יותר.'
      : 'הוסף כרטיס';
    if (!cardsStatus.textContent || cardsStatus.textContent === 'עדיין אין כרטיסים.' ||
        cardsStatus.textContent === 'כל הכרטיסים מוסתרים מדף הבית וזמינים בחיפוש.') {
      cardsStatus.textContent = visibleCards.length ? '' : (cards.length ? 'כל הכרטיסים מוסתרים מדף הבית וזמינים בחיפוש.' : 'עדיין אין כרטיסים.');
    }
    renderContentScope();
    updateShowHiddenCardMenuItem();
  }

  function hiddenCards() {
    return cards.filter((card) => card.hiddenFromHome === true);
  }

  function selectedHiddenCardIds() {
    return [...hiddenCardsGrid.querySelectorAll('input[type="checkbox"][data-card-id]:checked')]
      .map((input) => String(input.dataset.cardId || ''))
      .filter(Boolean);
  }

  function updateHiddenCardsShowButton() {
    const count = selectedHiddenCardIds().length;
    hiddenCardsShowButton.disabled = count === 0;
    hiddenCardsShowButton.textContent = count > 1
      ? `הצג ${count} כרטיסים בדף הבית`
      : 'הצג מסומנים בדף הבית';
  }

  function renderHiddenCardsDialogOptions() {
    const hidden = hiddenCards();
    hiddenCardsGrid.replaceChildren();

    for (const card of hidden) {
      const item = document.createElement('label');
      const checkbox = document.createElement('input');
      const name = document.createElement('span');

      item.className = 'hidden-card-choice';
      checkbox.type = 'checkbox';
      checkbox.className = 'hidden-card-choice-checkbox';
      checkbox.dataset.cardId = String(card.id);
      checkbox.setAttribute('aria-label', `בחר את הכרטיס ${card.name}`);

      name.className = 'hidden-card-choice-name';
      name.setAttribute('data-i18n-skip', 'true');
      name.textContent = card.name;

      checkbox.addEventListener('change', updateHiddenCardsShowButton);
      item.append(checkbox, createCardIcon(card.name), name);
      hiddenCardsGrid.append(item);
    }

    const hasHidden = hidden.length > 0;
    hiddenCardsEmpty.classList.toggle('hidden', hasHidden);
    hiddenCardsGrid.classList.toggle('hidden', !hasHidden);
    updateHiddenCardsShowButton();
    return hasHidden;
  }

  function openHiddenCardsDialog() {
    addCardMenu.classList.add('hidden');
    addCardButton.setAttribute('aria-expanded', 'false');
    const hasHidden = renderHiddenCardsDialogOptions();
    if (!hiddenCardsDialog.open) hiddenCardsDialog.showModal();
    queueMicrotask(() => {
      const target = hasHidden
        ? hiddenCardsGrid.querySelector('input[type="checkbox"]')
        : hiddenCardsCancelButton;
      if (!(target instanceof HTMLElement)) return;
      try { target.focus({ preventScroll: true }); } catch (_) { target.focus(); }
    });
  }

  function closeHiddenCardsDialog() {
    if (hiddenCardsDialog.open) hiddenCardsDialog.close();
    queueMicrotask(() => {
      try { addCardButton.focus({ preventScroll: true }); } catch (_) { addCardButton.focus(); }
    });
  }

  async function showHiddenCardsOnHome(cardIds) {
    if (cardsFutureStorageBlocked) return;
    const ids = new Set((Array.isArray(cardIds) ? cardIds : []).map(String).filter(Boolean));
    if (!ids.size) return;

    const changed = [];
    const now = new Date().toISOString();
    cards = cards.map((card, index) => {
      if (!ids.has(String(card.id)) || card.hiddenFromHome !== true) return card;
      changed.push({ index, card });
      return { ...card, hiddenFromHome: false, updatedAt: now };
    });

    if (!changed.length) {
      renderHiddenCardsDialogOptions();
      return;
    }

    renderCards();
    renderContentScope();

    try {
      await saveCards();
      closeHiddenCardsDialog();
      setCardStatus(
        changed.length === 1
          ? `הכרטיס „${changed[0].card.name}” הוחזר לדף הבית.`
          : `${changed.length} כרטיסים הוחזרו לדף הבית.`,
        false
      );
    } catch (error) {
      if (error?.rollbackAllowed !== false) {
        for (const { index, card } of changed) cards[index] = card;
      }
      renderCards();
      renderContentScope();
      renderHiddenCardsDialogOptions();
      setCardStatus('הצגת הכרטיסים נכשלה.', true);
      console.error('[home-page] Restoring hidden cards failed', error);
    }
  }

  function closeCardActionsMenus() {
    document.querySelectorAll('.card-actions-menu').forEach((menu) => menu.remove());
    document.querySelectorAll('.card-more[aria-expanded="true"]').forEach((button) => {
      button.setAttribute('aria-expanded', 'false');
    });
  }

  function menuAction(menu, label, action, className = '', title = '') {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.className = className;
    if (title) button.dataset.tooltip = title;
    button.setAttribute('role', 'menuitem');
    button.addEventListener('click', () => {
      closeCardActionsMenus();
      void action();
    });
    menu.append(button);
  }

  async function hideCardFromHome(card) {
    if (!card || cardsFutureStorageBlocked) return;
    const index = cards.findIndex((item) => String(item.id) === String(card.id));
    if (index < 0) return;
    const previous = cards[index];
    cards[index] = { ...previous, hiddenFromHome: true, updatedAt: new Date().toISOString() };
    renderCards();
    renderContentScope();
    try {
      await saveCards();
      setCardStatus(`הכרטיס „${previous.name}” הוסתר מדף הבית וזמין בחיפוש.`, false);
    } catch (error) {
      if (error?.rollbackAllowed !== false) cards[index] = previous;
      renderCards();
      renderContentScope();
      setCardStatus('הסתרת הכרטיס נכשלה.', true);
      console.error('[home-page] Card hide failed', error);
    }
  }

  function openCardActionsMenu(card, anchor) {
    closeCardActionsMenus();
    anchor.setAttribute('aria-expanded', 'true');
    const menu = document.createElement('div');
    menu.className = 'card-actions-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', `פעולות עבור ${card.name}`);
    menuAction(menu, 'עריכת הכרטיס', () => openCardEditor(card));
    menuAction(menu, t('חפש בכרטיס זה'), () => searchInsideCard(card.id));
    menuAction(menu, 'פתח ספרים נבחרים', () => openSelectedBooks(card));
    menuAction(menu, 'עדכן מהמיקומים הנוכחיים', () => updateCardPositions(card));
    menuAction(menu, 'בדוק והשלם מזהי ספרים', () => repairCardBooks(card));
    menuAction(menu, 'העתק את רשימת הספרים', () => copyCardBookList(card));
    menuAction(menu, 'הסתרה מדף הבית', () => hideCardFromHome(card), '', 'הכרטיס יהיה זמין רק עבור בחירת ספרים לחיפוש');
    menuAction(menu, 'מחק כרטיס', () => deleteCard(card), 'danger-menu');
    document.body.append(menu);
    const rect = anchor.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuRect.width - 8));
    const preferredTop = rect.bottom + 6;
    const top = preferredTop + menuRect.height > window.innerHeight - 8
      ? Math.max(8, rect.top - menuRect.height - 6)
      : preferredTop;
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.addEventListener('keydown', (event) => {
      const items = [...menu.querySelectorAll('[role="menuitem"]')];
      const current = items.indexOf(document.activeElement);
      const returnToCard = () => {
        const cardButton = anchor.closest('.card-shortcut-wrap')?.querySelector('.card-shortcut');
        closeCardActionsMenus();
        (cardButton instanceof HTMLElement ? cardButton : anchor).focus({ preventScroll: true });
      };
      let target = null;
      if (event.key === 'ArrowDown') target = items[(current + 1 + items.length) % items.length];
      else if (event.key === 'ArrowUp') target = items[(current - 1 + items.length) % items.length];
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        returnToCard();
        return;
      }
      else if (event.key === 'Home') target = items[0];
      else if (event.key === 'End') target = items.at(-1);
      else if (event.key === 'Escape') {
        event.preventDefault();
        returnToCard();
        return;
      }
      if (target) {
        event.preventDefault();
        target.focus();
      }
    });
    menu.querySelector('button')?.focus();
  }

  function readerTabs(state) {
    // The documented SDK returns one representative per top-level tab.
    // For a combined tab this is its active pane (or first pane when inactive).
    // Do not infer that an unreported side pane is closed.
    const candidates = [state?.openTabs, state?.openBooks, state?.tabs, state?.books];
    return candidates.find(Array.isArray) || [];
  }

  async function getOpenBooks() {
    const response = await window.Otzaria.call('reader.getCurrentState', {});
    return readerTabs(unwrapHostResponse(response)).map(sanitizeCardBook).filter(Boolean);
  }

  function sameCardBook(left, right) {
    const leftUid = String(left?.bookUid || left?.uid || '').trim();
    const rightUid = String(right?.bookUid || right?.uid || '').trim();
    if (leftUid && rightUid) return leftUid === rightUid;

    const leftExternal = normalizeCardExternalIdentity(left?.external);
    const rightExternal = normalizeCardExternalIdentity(right?.external);
    if (leftExternal || rightExternal) {
      return Boolean(
        leftExternal && rightExternal &&
        leftExternal.provider === rightExternal.provider &&
        String(leftExternal.id) === String(rightExternal.id)
      );
    }

    const leftId = numericBookId(left?.id);
    const rightId = numericBookId(right?.id);
    if (leftId !== null || rightId !== null) {
      if (leftId === null || rightId === null || leftId !== rightId) return false;
      const leftType = String(left?.type || '').trim();
      const rightType = String(right?.type || '').trim();
      if (leftType && rightType && leftType !== rightType) return false;
      const leftSource = String(left?.source || '').trim();
      const rightSource = String(right?.source || '').trim();
      return !leftSource || !rightSource || leftSource === rightSource;
    }

    // If only one side exposes a UID and neither numeric/external identity
    // matched above, do not collapse it through an ambiguous name/bookId.
    if (leftUid || rightUid) return false;

    const leftBookId = String(left?.bookId || '').trim();
    const rightBookId = String(right?.bookId || '').trim();
    if (!leftBookId || !rightBookId || leftBookId !== rightBookId) return false;
    const leftType = String(left?.type || '').trim();
    const rightType = String(right?.type || '').trim();
    if (leftType && rightType && leftType !== rightType) return false;
    const leftSource = String(left?.source || '').trim();
    const rightSource = String(right?.source || '').trim();
    return !leftSource || !rightSource || leftSource === rightSource;
  }

  function addBooksToEditor(books) {
    try { appendEditorBooksWithinLimits(books); }
    catch (error) { setCardStatus(error.message, true); return false; }
    renderEditorBooks();
    return true;
  }

  function editorDataWithinLimits(books, rules = []) {
    if (!Array.isArray(books) || books.length > CARD_MAX_BOOKS ||
        books.some((book) => Array.isArray(book?.positions) && book.positions.length > CARD_MAX_POSITIONS_PER_BOOK) ||
        (Array.isArray(rules) && rules.length > 100)) {
      setCardStatus(`כרטיס יכול להכיל עד ${CARD_MAX_BOOKS} ספרים, ${CARD_MAX_POSITIONS_PER_BOOK} מיקומים לספר ו־100 קבוצות פתיחה. הנתונים לא נחתכו.`, true);
      return false;
    }
    return true;
  }

  function appendEditorBooksWithinLimits(books) {
    // Plan the entire addition first so a failed links/import operation keeps
    // both the current card and the input intact for a correction and retry.
    const planned = editingCardBooks.map((book) => ({ book, positions: [...book.positions], fresh: false }));
    let added = 0;
    for (const raw of books) {
      if (Array.isArray(raw?.positions) && raw.positions.length > CARD_MAX_POSITIONS_PER_BOOK) {
        throw new Error(`אפשר להוסיף עד ${CARD_MAX_POSITIONS_PER_BOOK} מיקומים לספר.`);
      }
      const book = sanitizeCardBook(raw);
      if (!book) continue;
      const existing = planned.find((item) => sameCardBook(item.book, book));
      if (!existing) {
        if (planned.length >= CARD_MAX_BOOKS) throw new Error(`אפשר להוסיף עד ${CARD_MAX_BOOKS} ספרים לכרטיס.`);
        planned.push({ book, positions: book.positions, fresh: true });
        added += book.positions.length;
        continue;
      }
      for (const position of book.positions) {
        if (!existing.positions.some((item) => item.index === position.index)) {
          if (existing.positions.length >= CARD_MAX_POSITIONS_PER_BOOK) throw new Error(`אפשר להוסיף עד ${CARD_MAX_POSITIONS_PER_BOOK} מיקומים לספר.`);
          existing.positions.push({ ...position });
          added += 1;
        }
      }
    }
    for (const item of planned) {
      item.book.positions = item.positions;
      if (item.fresh) editingCardBooks.push(item.book);
    }
    return added;
  }

  function positionUnit(type) {
    if (type === 'text') return 'שורה';
    if (type === 'pdf') return 'עמוד';
    return 'מיקום';
  }


  const CARD_EDITOR_DRAFTS_KEY = 'home_page_card_editor_drafts_v1';
  const CARD_EDITOR_DRAFT_LIMIT = 20;
  const CARD_EDITOR_DRAFT_MAX_BYTES = 2 * 1024 * 1024;
  const CARD_EDITOR_RECOVERY_DELAY_MS = 250;
  const CARD_EDITOR_RECOVERY_MAX_WAIT_MS = 1000;
  const EDITOR_TOC_CACHE_LIMIT = 40;
  const EDITOR_TOC_CACHE_MAX_BYTES = 2 * 1024 * 1024;
  const EDITOR_TOC_CACHE_TTL_MS = 5 * 60 * 1000;
  const EDITOR_TOC_MAX_CONCURRENT = 2;
  const EDITOR_TOC_MAX_QUEUED = 16;
  const editorTocCache = new Map();
  const editorTocInFlight = new Map();
  const editorTocQueue = [];
  let editorTocCacheBytes = 0;
  let editorTocActive = 0;
  let editorBackgroundGeneration = 0;
  let cardRecoveryTimer = null;
  let cardRecoveryMaxTimer = null;
  let cardRecoveryPending = false;
  let lastCardRecoverySerialized = null;
  const editorBookRows = new Map();
  const editorLayoutRows = new Map();
  let expandedEditorLayoutRule = null;
  let editorOpenBooks = [];
  let cardSuggestionMatches = [];
  let cardSuggestionTimer = null;
  let cardPreviewRequestId = 0;
  let currentCardDraftId = null;
  let suspendedCardDrafts = [];

  function setCardStatus(message = '', isError = false) {
    const draftStatus = document.getElementById('card-draft-status');
    draftStatus.textContent = t(message);
    draftStatus.classList.toggle('error', Boolean(isError));
    cardEditorStatus.textContent = t(message);
    cardEditorStatus.classList.toggle('error', Boolean(isError));
  }

  function setCardNameError(message = '') {
    cardNameError.textContent = message;
    cardNameError.classList.toggle('hidden', !message);
    cardName.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  function editorFirstPosition(book) {
    return String(book?.type || '').toLocaleLowerCase('en') === 'pdf' ? 1 : 0;
  }

  function editorNormalizeIndex(book, value) {
    const minimum = editorFirstPosition(book);
    const numeric = Number(value);
    return Number.isInteger(numeric) && numeric >= minimum ? numeric : minimum;
  }

  function editorBookIdentity(book) {
    const external = normalizeCardExternalIdentity(book?.external);
    if (external) return { external };

    const id = numericBookId(book?.id);
    if (id !== null) {
      return {
        id,
        ...(book?.type ? { type: book.type } : {}),
        ...(book?.source ? { source: book.source } : {})
      };
    }

    return {
      bookId: String(book?.bookId || book?.title || '').trim(),
      ...(book?.type ? { type: book.type } : {}),
      ...(book?.source ? { source: book.source } : {})
    };
  }

  async function editorLibraryCall(method, book, extra = {}, isCurrent = () => true) {
    if (!isCurrent()) throw editorCancelledError();
    const rich = { ...editorBookIdentity(book), ...extra };
    try {
      return unwrapHostResponse(await window.Otzaria.call(method, rich));
    } catch (richError) {
      if (!isCurrent()) throw editorCancelledError();
      const bookId = String(book?.bookId || book?.title || '').trim();
      if (!bookId) throw richError;
      try {
        return unwrapHostResponse(await window.Otzaria.call(method, { bookId, ...extra }));
      } catch {
        throw richError;
      }
    }
  }

  function cleanEditorPreview(raw) {
    let source = typeof raw === 'string'
      ? raw
      : typeof raw?.content === 'string'
        ? raw.content
        : typeof raw?.text === 'string'
          ? raw.text
          : String(raw || '');

    try {
      const parsed = new DOMParser().parseFromString(source, 'text/html');
      parsed.querySelectorAll('script, style, template, noscript, svg, canvas')
        .forEach((element) => element.remove());
      source = parsed.body?.textContent || '';
      if (/<\/?[a-z][^>]*>/i.test(source)) {
        const decoded = new DOMParser().parseFromString(source, 'text/html');
        decoded.querySelectorAll('script, style, template, noscript, svg, canvas')
          .forEach((element) => element.remove());
        source = decoded.body?.textContent || '';
      }
    } catch {
      source = source.replace(/<[^>]*>/g, ' ');
    }

    return source
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
      .replace(/[ \t\f\v]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  async function loadEditorPreview(book, isCurrent = () => true) {
    try {
      const content = await editorLibraryCall('library.getBookContent', book, {
        offset: 0,
        limit: 1800
      }, isCurrent);
      const text = cleanEditorPreview(content);
      if (text) return text;
      return book.type === 'pdf'
        ? 'אוצריא לא החזירה טקסט מתוך ה־PDF. ניתן לזהות את הספר לפי השם והנתיב ולאשר את הוספתו.'
        : 'לא נמצא טקסט להצגה בתחילת הספר.';
    } catch (error) {
      console.warn('[home-page] Book preview unavailable', error);
      return book.type === 'pdf'
        ? 'אוצריא אינה מאפשרת כרגע להציג את עמוד ה־PDF מתוך תוסף. ניתן לזהות את הספר לפי השם והנתיב ולאשר את הוספתו.'
        : 'לא ניתן היה לטעון את תחילת הספר. ניתן לזהות אותו לפי השם והנתיב המופיעים למעלה.';
    }
  }

  function editorCancelledError() {
    const error = new Error('Editor operation cancelled');
    error.name = 'AbortError';
    return error;
  }

  function editorWorkIsCurrent(generation) {
    return generation === editorBackgroundGeneration && !pluginSuspended && document.visibilityState !== 'hidden';
  }

  function cancelEditorBackgroundWork() {
    editorBackgroundGeneration += 1;
    cardPreviewRequestId += 1;
    cardSearchSequence += 1;
    clearTimeout(cardSuggestionTimer);
    clearTimeout(unsavedChangesRetryTimer);
    unsavedChangesRetryTimer = null;
    while (editorTocQueue.length) editorTocQueue.shift().reject(editorCancelledError());
    // In-flight host RPCs cannot be cancelled by this SDK. Their continuations
    // check the generation before another RPC, a cache write, or UI update.
    editorTocInFlight.clear();
  }

  function invalidateEditorTocCache() {
    cancelEditorBackgroundWork();
    editorTocCache.clear();
    editorTocCacheBytes = 0;
  }

  function normalizeEditorTocEntries(value) {
    return Array.isArray(value) ? value.filter((item) => Number.isInteger(Number(item?.index))) : [];
  }

  function editorTocCacheKey(book, structureKey = '') {
    return JSON.stringify([book?.bookUid || '', editorBookIdentity(book), structureKey]);
  }

  function readEditorTocCache(key) {
    const entry = editorTocCache.get(key);
    if (!entry) return null;
    editorTocCache.delete(key);
    if (Date.now() - entry.createdAt > EDITOR_TOC_CACHE_TTL_MS) {
      editorTocCacheBytes -= entry.bytes;
      return null;
    }
    editorTocCache.set(key, entry);
    return entry.value;
  }

  function cacheEditorToc(key, value) {
    const bytes = JSON.stringify(value).length * 2;
    if (bytes > EDITOR_TOC_CACHE_MAX_BYTES) return;
    const previous = editorTocCache.get(key);
    if (previous) { editorTocCacheBytes -= previous.bytes; editorTocCache.delete(key); }
    while (editorTocCache.size && (editorTocCache.size >= EDITOR_TOC_CACHE_LIMIT ||
        editorTocCacheBytes + bytes > EDITOR_TOC_CACHE_MAX_BYTES)) {
      const oldest = editorTocCache.keys().next().value;
      editorTocCacheBytes -= editorTocCache.get(oldest).bytes;
      editorTocCache.delete(oldest);
    }
    editorTocCache.set(key, { value, bytes, createdAt: Date.now() });
    editorTocCacheBytes += bytes;
  }

  function pumpEditorTocQueue() {
    while (editorTocActive < EDITOR_TOC_MAX_CONCURRENT && editorTocQueue.length) {
      const task = editorTocQueue.shift();
      if (!editorWorkIsCurrent(task.generation)) { task.reject(editorCancelledError()); continue; }
      editorTocActive += 1;
      Promise.resolve().then(task.run).then(task.resolve, task.reject).finally(() => {
        editorTocActive -= 1;
        pumpEditorTocQueue();
      });
    }
  }

  function requestEditorToc(book, structureKey = '', consumerIsCurrent = () => true) {
    const key = editorTocCacheKey(book, structureKey);
    const cached = readEditorTocCache(key);
    if (cached) return Promise.resolve(cached);
    if (editorTocInFlight.has(key)) {
      const existing = editorTocInFlight.get(key);
      if (existing.consumers.size < 64) existing.consumers.add(consumerIsCurrent);
      return existing;
    }
    const generation = editorBackgroundGeneration;
    if (!editorWorkIsCurrent(generation)) return Promise.reject(editorCancelledError());
    if (editorTocQueue.length >= EDITOR_TOC_MAX_QUEUED) {
      return Promise.reject(new Error('יש להמתין לסיום טעינת תוכן העניינים ולנסות שוב.'));
    }
    const consumers = new Set([consumerIsCurrent]);
    const isCurrent = () => editorWorkIsCurrent(generation) && [...consumers].some((needed) => needed());
    const promise = new Promise((resolve, reject) => {
      editorTocQueue.push({ generation, resolve, reject, run: async () => {
        if (!isCurrent()) throw editorCancelledError();
        const bookId = String(book?.bookId || book?.title || '').trim();
        let value;
        if (structureKey) {
          value = normalizeEditorTocEntries(unwrapHostResponse(await window.Otzaria.call('library.getBookAltToc', {
            bookId, structureKey
          })));
        } else {
          const regular = await editorLibraryCall('library.getBookToc', book, {}, isCurrent);
          if (!isCurrent()) throw editorCancelledError();
          let structures = [];
          if (bookId) {
            try {
              structures = unwrapHostResponse(await window.Otzaria.call('library.listBookAltStructures', { bookId }));
            } catch (error) {
              // Older supported hosts can explicitly lack this optional API.
              if (!/unsupported|not[_ ]?implemented|unknown[_ ]?method|method[_ ]?not[_ ]?found/i.test(String(error?.code || '') + ' ' + String(error?.message || ''))) throw error;
            }
          }
          value = normalizeEditorTocEntries(regular).concat((Array.isArray(structures) ? structures : [])
            .filter((structure) => structure?.key).map((structure) => ({
              text: String(structure.heTitle || structure.title || 'חלוקה נוספת'),
              structureKey: String(structure.key), isAlternative: true
            })));
        }
        if (!isCurrent()) throw editorCancelledError();
        cacheEditorToc(key, value);
        return value;
      } });
    });
    promise.consumers = consumers;
    editorTocInFlight.set(key, promise);
    promise.finally(() => {
      if (editorTocInFlight.get(key) === promise) editorTocInFlight.delete(key);
    }).catch(() => {});
    pumpEditorTocQueue();
    return promise;
  }

  function loadEditorToc(book, isCurrent) {
    return requestEditorToc(book, '', isCurrent);
  }

  async function expandEditorAlternative(select, book, currentIndex, isCurrent = () => true) {
    if (!select.value.startsWith('alt:')) return false;
    const structureKey = select.value.slice(4);
    const selected = select.selectedOptions[0];
    const generation = editorBackgroundGeneration;
    select.disabled = true;
    // Preserve the actual saved position while the structure is loading; an
    // immediate Add click must not interpret "alt:key" as position zero.
    select.value = String(editorNormalizeIndex(book, currentIndex));
    try {
      const entries = await requestEditorToc(book, structureKey, () =>
        isCurrent() && select.isConnected && Boolean(select.closest('dialog')?.open));
      if (!editorWorkIsCurrent(generation) || !isCurrent() || !select.isConnected) return true;
      if (!entries.length) { setCardStatus('לא נמצאו מיקומים בחלוקה שנבחרה.'); return true; }
      const marker = document.createElement('option');
      marker.textContent = selected?.textContent || '';
      marker.disabled = true;
      marker.dataset.i18nSkip = '';
      select.insertBefore(marker, selected || null);
      for (const item of entries) {
        const option = document.createElement('option');
        option.value = String(item.index);
        option.textContent = item.displayText || item.text || `מיקום ${item.index}`;
        option.dataset.i18nSkip = '';
        option.disabled = Boolean(item.isGroup || item.isSection);
        select.insertBefore(option, selected || null);
      }
      selected?.remove();
      setCardStatus('תוכן העניינים נטען. בחר את המיקום הרצוי.');
    } catch (error) {
      if (error.name !== 'AbortError' && editorWorkIsCurrent(generation) && isCurrent()) setCardStatus('טעינת תוכן העניינים נכשלה. אפשר לבחור שוב ולנסות שנית.', true);
    } finally {
      if (editorWorkIsCurrent(generation) && isCurrent()) {
        select.disabled = false;
        select.value = String(editorNormalizeIndex(book, currentIndex));
      }
    }
    return true;
  }

  function fillEditorToc(select, toc, currentIndex, book) {
    select.replaceChildren();

    const first = document.createElement('option');
    first.value = String(editorFirstPosition(book));
    first.textContent = 'תחילת הספר';
    select.append(first);

    for (const item of toc) {
      const option = document.createElement('option');
      option.value = item.isAlternative ? `alt:${item.structureKey}` : String(Number(item.index));
      option.dataset.i18nSkip = '';
      const text = item.text || `מיקום ${item.index}`;
      if (item.isAlternative) {
        option.textContent = `▸ ${text}…`;
      } else if (item.isSection) {
        option.textContent = `━━ ${text} ━━`;
        option.className = 'toc-section-option';
        option.disabled = true;
      } else if (item.isGroup) {
        option.textContent = `— ${text} —`;
        option.className = 'toc-group-option';
        option.disabled = true;
      } else {
        const depth = Math.max(0, Number(item.level || 1) - 1);
        option.textContent = item.displayText ||
          `${'—'.repeat(depth)}${depth ? ' ' : ''}${text}`;
      }
      select.append(option);
    }

    const desired = String(editorNormalizeIndex(book, currentIndex));
    if (![...select.options].some((option) => option.value === desired)) {
      const saved = document.createElement('option');
      saved.value = desired;
      saved.textContent = `המיקום השמור (${desired})`;
      select.append(saved);
    }
    select.value = desired;
  }

  function editorBookUrl(book) {
    const id = numericBookId(book?.id);
    if (id === null) return `פתיחה לפי שם: ${book?.title || book?.bookId || ''}`;
    return `otzaria://open/${book.type === 'pdf' ? 'pdf' : 'book'}/${id}`;
  }

  function editorCurrentLocation(book) {
    const current = editorOpenBooks.find((candidate) => sameCardBook(candidate, book));
    if (!current) return {
      index: editorFirstPosition(book),
      ref: null
    };
    const first = current.positions?.[0] || { index: current.index, ref: current.ref };
    return {
      index: editorNormalizeIndex(book, first?.index),
      ref: String(first?.ref || current.ref || '').trim() || null
    };
  }

  function hideCardSuggestions() {
    cardSearchSequence += 1;
    clearTimeout(cardSuggestionTimer);
    cardSuggestionTimer = null;
    cardSuggestionMatches = [];
    activeCardBookResultIndex = -1;
    cardBookResults.replaceChildren();
    cardBookResults.classList.add('hidden');
    cardBookSearch.setAttribute('aria-expanded', 'false');
    cardBookSearch.removeAttribute('aria-activedescendant');
  }

  function renderCardSuggestions() {
    cardBookResults.replaceChildren();

    if (!cardSuggestionMatches.length) {
      hideCardSuggestions();
      return;
    }

    cardSuggestionMatches.forEach((book, index) => {
      const button = document.createElement('button');
      const title = document.createElement('span');
      const path = document.createElement('span');

      button.type = 'button';
      button.className = 'book-suggestion';
      button.id = `book-suggestion-${index}`;
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(index === activeCardBookResultIndex));
      button.classList.toggle('active', index === activeCardBookResultIndex);

      title.textContent = book.title;
      path.className = 'suggestion-path';
      path.textContent = bookTypeLabel(book.type) +
        (book.path ? ` · ${book.path}` : '');

      button.append(title, path);

      let started = false;
      const choose = (event) => {
        event.preventDefault();
        if (started) return;
        started = true;
        void confirmAndAddEditorBook(book);
      };
      button.addEventListener('mousedown', choose);
      button.addEventListener('click', choose);
      cardBookResults.append(button);
    });

    cardBookResults.classList.remove('hidden');
    cardBookSearch.setAttribute('aria-expanded', 'true');

    if (activeCardBookResultIndex >= 0) {
      const id = `book-suggestion-${activeCardBookResultIndex}`;
      cardBookSearch.setAttribute('aria-activedescendant', id);
      document.getElementById(id)?.scrollIntoView({ block: 'nearest' });
    } else {
      cardBookSearch.removeAttribute('aria-activedescendant');
    }
  }

  function askEditorBookConfirmation(book, hasNext) {
    return new Promise((resolve) => {
      const resumeEditor = cardEditor.open;
      if (resumeEditor) { flushCardEditorRecovery(); cardEditor.close(); }

      cardPreviewTitle.textContent = book.title;
      cardPreviewDetails.textContent =
        bookTypeLabel(book.type) + (book.path ? ` · ${book.path}` : '');
      cardPreviewContent.textContent = 'טוען את תחילת הספר…';
      cardPreviewNext.classList.toggle('hidden', !hasNext);

      const finish = (result) => {
        cardPreviewCancel.removeEventListener('click', cancel);
        cardPreviewNext.removeEventListener('click', next);
        cardPreviewAdd.removeEventListener('click', add);
        cardPreviewDialog.removeEventListener('cancel', dialogCancel);
        if (cardPreviewDialog.open) cardPreviewDialog.close();
        if (resumeEditor && !cardEditor.open) cardEditor.showModal();
        resolve(result);
      };

      const cancel = () => finish('cancel');
      const next = () => finish('next');
      const add = () => finish('add');
      const dialogCancel = (event) => {
        event.preventDefault();
        finish('cancel');
      };

      cardPreviewCancel.addEventListener('click', cancel);
      cardPreviewNext.addEventListener('click', next);
      cardPreviewAdd.addEventListener('click', add);
      cardPreviewDialog.addEventListener('cancel', dialogCancel);
      cardPreviewDialog.showModal();
    });
  }

  async function confirmAndAddEditorBook(rawBook, hasNext = false) {
    const book = sanitizeCardBook(rawBook);
    if (!book) return 'cancel';

    const location = editorCurrentLocation(book);
    book.index = location.index;
    book.positions = [{
      index: location.index,
      ...(location.ref ? { ref: location.ref } : {})
    }];

    const requestId = ++cardPreviewRequestId;
    fillEditorToc(cardPreviewTocSelect, [], location.index, book);
    cardPreviewTocLabel.classList.add('hidden');
    cardPreviewTocLabel.textContent = 'תוכן עניינים';
    cardPreviewTocSelect.classList.add('hidden');
    cardPreviewTocSelect.disabled = false;

    const isCurrent = () => requestId === cardPreviewRequestId && !pluginSuspended && document.visibilityState !== 'hidden';
    cardPreviewTocSelect.onchange = () => {
      if (isCurrent()) void expandEditorAlternative(cardPreviewTocSelect, book, location.index, isCurrent);
    };
    void loadEditorPreview(book, isCurrent).then((preview) => {
      if (requestId !== cardPreviewRequestId || !cardPreviewDialog.open) return;
      cardPreviewContent.textContent = preview;
    });

    void loadEditorToc(book, isCurrent).then((toc) => {
      if (requestId !== cardPreviewRequestId || !cardPreviewDialog.open) return;
      fillEditorToc(cardPreviewTocSelect, toc, location.index, book);
      cardPreviewTocLabel.classList.toggle('hidden', !toc.length);
      cardPreviewTocSelect.classList.toggle('hidden', !toc.length);
    }).catch((error) => {
      if (error.name !== 'AbortError' && isCurrent() && cardPreviewDialog.open) {
        cardPreviewTocLabel.classList.remove('hidden');
        cardPreviewTocLabel.textContent = 'תוכן העניינים לא נטען. אפשר להוסיף את הספר ולנסות שוב בעורך.';
      }
    });

    const decision = await askEditorBookConfirmation(book, hasNext);
    if (requestId !== cardPreviewRequestId) return 'cancel';
    if (requestId === cardPreviewRequestId) cardPreviewRequestId += 1;
    if (decision !== 'add') return decision;

    const selectedIndex = cardPreviewTocSelect.classList.contains('hidden')
      ? location.index
      : editorNormalizeIndex(book, cardPreviewTocSelect.value);

    const existing = editingCardBooks.find((candidate) => sameCardBook(candidate, book));
    if (existing) {
      if (existing.positions.some((position) =>
        editorNormalizeIndex(existing, position.index) === selectedIndex
      )) {
        setCardStatus(`הספר “${book.title}” כבר נמצא בכרטיס במיקום זה.`, true);
        return 'duplicate';
      }
      if (existing.positions.length >= CARD_MAX_POSITIONS_PER_BOOK) {
        setCardStatus(`אפשר להוסיף עד ${CARD_MAX_POSITIONS_PER_BOOK} מיקומים לספר.`, true);
        return 'cancel';
      }
      existing.positions.push({ index: selectedIndex });
      existing.index = existing.positions[0]?.index ?? selectedIndex;
      setCardStatus(`נוסף מיקום נוסף עבור “${book.title}”.`);
    } else {
      if (editingCardBooks.length >= CARD_MAX_BOOKS) {
        setCardStatus(`אפשר להוסיף עד ${CARD_MAX_BOOKS} ספרים לכרטיס.`, true);
        return 'cancel';
      }
      book.positions = [{ index: selectedIndex }];
      book.index = selectedIndex;
      book.positionMode = 'fixed';
      editingCardBooks.push(book);
      setCardStatus(`“${book.title}” נוסף לכרטיס.`);
    }

    cardBookSearch.value = '';
    hideCardSuggestions();
    renderEditorBooks();
    return 'add';
  }

  async function previewSearchMatches() {
    const query = cardBookSearch.value.trim();
    const matches = await searchBooksForCard(query);
    if (!matches.length) return;

    for (let index = 0; index < matches.length; index += 1) {
      const decision = await confirmAndAddEditorBook(
        matches[index],
        index < matches.length - 1
      );
      if (decision === 'add' || decision === 'cancel' || decision === 'duplicate') break;
    }
  }

  function normalizeEditingCardLayoutRules() {
    // Preserve a partly edited group. Validation belongs to explicit save;
    // removing one of two checkboxes must not delete the group itself.
    editingCardLayoutRules = editingCardLayoutRules.filter((rule) => rule && typeof rule === 'object');
    for (const rule of editingCardLayoutRules) {
      rule.mode = rule.mode === 'side' ? 'side' : 'large';
      rule.bookIndexes = [...new Set((rule.bookIndexes || []).filter((index) =>
        Number.isInteger(index) && index >= 0 && index < editingCardBooks.length))].sort((a, b) => a - b);
    }
  }

  function remapEditingCardLayoutRules(previousBooks) {
    const newIndexes = new Map(editingCardBooks.map((book, index) => [book, index]));
    for (const rule of editingCardLayoutRules) {
      rule.bookIndexes = (rule.bookIndexes || []).map((index) => newIndexes.get(previousBooks[index]))
        .filter(Number.isInteger).sort((a, b) => a - b);
    }
  }

  function moveEditorBook(book, toIndex) {
    const from = editingCardBooks.indexOf(book);
    if (from < 0 || toIndex < 0 || toIndex >= editingCardBooks.length || from === toIndex) return;
    const previousBooks = [...editingCardBooks];
    editingCardBooks.splice(from, 1);
    editingCardBooks.splice(toIndex, 0, book);
    remapEditingCardLayoutRules(previousBooks);
    renderEditorBooks();
  }

  function renderCardLayoutRuleChoices(rule, entry) {
    const body = entry.body;
    body.replaceChildren();
    if (!entry.element.open) return;
    const mode = document.createElement('select');
    mode.className = 'card-layout-rule-mode';
    mode.innerHTML = '<option value="side">הספרים האלה ייפתחו זה לצד זה</option><option value="large">הספרים האלה ייפתחו בחלונית גדולה</option>';
    mode.value = rule.mode;
    mode.setAttribute('aria-label', 'אופן פתיחה לקבוצה');
    const hint = document.createElement('div');
    hint.className = 'card-layout-rule-hint';
    const updateHint = () => {
      hint.textContent = rule.mode === 'side'
        ? 'בחר בדיוק שני ספרים שייפתחו יחד.'
        : 'בחר ספר אחד או יותר; הם ייפתחו בחלוניות גדולות לפי הסדר בכרטיס.';
    };
    updateHint();
    mode.addEventListener('change', () => {
      rule.mode = mode.value;
      updateHint();
      if (rule.mode === 'side' && rule.bookIndexes.length !== 2) setCardStatus('בפתיחה זה לצד זה יש לבחור בדיוק שני ספרים.');
    });
    const choices = document.createElement('div');
    choices.className = 'card-layout-rule-choices';
    editingCardBooks.forEach((book, bookIndex) => {
      const label = document.createElement('label');
      label.className = 'card-layout-book-choice';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = rule.bookIndexes.includes(bookIndex);
      checkbox.addEventListener('change', () => {
        const index = editingCardBooks.indexOf(book);
        if (index < 0) return;
        if (checkbox.checked && rule.mode === 'side' && rule.bookIndexes.length >= 2) {
          checkbox.checked = false;
          setCardStatus('בפתיחה זה לצד זה אפשר לבחור בדיוק שני ספרים.');
          return;
        }
        rule.bookIndexes = checkbox.checked
          ? [...new Set([...rule.bookIndexes, index])].sort((a, b) => a - b)
          : rule.bookIndexes.filter((candidate) => candidate !== index);
        entry.summary.textContent = `קבוצה ${editingCardLayoutRules.indexOf(rule) + 1} · ${rule.bookIndexes.length} ספרים`;
        setCardStatus(rule.mode === 'side' && rule.bookIndexes.length !== 2
          ? 'בפתיחה זה לצד זה יש לבחור בדיוק שני ספרים.' : '');
      });
      const text = document.createElement('span');
      text.dataset.i18nSkip = '';
      text.textContent = `${bookIndex + 1}. ${book.title}`;
      label.append(checkbox, text);
      choices.append(label);
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary card-layout-rule-remove';
    remove.textContent = 'הסר קבוצה';
    remove.addEventListener('click', () => {
      const index = editingCardLayoutRules.indexOf(rule);
      if (index < 0) return;
      editingCardLayoutRules.splice(index, 1);
      renderCardLayoutRules();
      persistCardEditorRecovery();
    });
    body.append(mode, hint, choices, remove);
  }

  function renderCardLayoutRules() {
    if (!cardLayoutRules) return;
    if (advancedCardOptions.classList.contains('hidden')) {
      cardLayoutRules.replaceChildren();
      editorLayoutRows.clear();
      expandedEditorLayoutRule = null;
      return;
    }
    normalizeEditingCardLayoutRules();
    const live = new Set(editingCardLayoutRules);
    for (const [rule, entry] of editorLayoutRows) {
      if (!live.has(rule)) { entry.element.remove(); editorLayoutRows.delete(rule); }
    }
    cardLayoutRulesEmpty?.classList.toggle('hidden', editingCardLayoutRules.length > 0);
    editingCardLayoutRules.forEach((rule, ruleIndex) => {
      let entry = editorLayoutRows.get(rule);
      if (!entry) {
        const element = document.createElement('details');
        element.className = 'card-layout-rule';
        const summary = document.createElement('summary');
        summary.className = 'card-layout-rule-header';
        const body = document.createElement('div');
        entry = { element, summary, body };
        element.append(summary, body);
        element.addEventListener('toggle', () => {
          if (element.open) {
            for (const [otherRule, other] of editorLayoutRows) {
              if (otherRule !== rule && other.element.open) {
                other.element.open = false;
                other.body.replaceChildren();
              }
            }
            expandedEditorLayoutRule = rule;
          } else if (expandedEditorLayoutRule === rule) expandedEditorLayoutRule = null;
          renderCardLayoutRuleChoices(rule, entry);
        });
        editorLayoutRows.set(rule, entry);
      }
      entry.summary.textContent = `קבוצה ${ruleIndex + 1} · ${rule.bookIndexes.length} ספרים`;
      if (cardLayoutRules.children[ruleIndex] !== entry.element) {
        cardLayoutRules.insertBefore(entry.element, cardLayoutRules.children[ruleIndex] || null);
      }
      if (entry.element.open) renderCardLayoutRuleChoices(rule, entry);
    });
  }

  function addCardLayoutRule() {
    if (editingCardBooks.length < 2) {
      setCardStatus('כדי ליצור קבוצת פתיחה צריך לפחות שני ספרים בכרטיס.');
      return;
    }
    if (editingCardLayoutRules.length >= 100) {
      setCardStatus('אפשר להוסיף עד 100 קבוצות פתיחה בכרטיס.', true);
      return;
    }
    const used = new Set(editingCardLayoutRules.flatMap((rule) => rule.bookIndexes || []));
    const available = editingCardBooks.map((_, index) => index).filter((index) => !used.has(index));
    const rule = { mode: 'side', bookIndexes: available.slice(0, 2) };
    editingCardLayoutRules.push(rule);
    renderCardLayoutRules();
    const entry = editorLayoutRows.get(rule);
    if (entry) entry.element.open = true;
    persistCardEditorRecovery();
  }

  function createEditorPositionRow(book, position, entry) {
    const row = document.createElement('div');
    const positionInput = document.createElement('input');
    const tocButton = document.createElement('button');
    const remove = document.createElement('button');
    const tocSelect = document.createElement('select');
    row.className = 'position-entry';
    position.index = editorNormalizeIndex(book, position.index);
    positionInput.className = 'index-input';
    positionInput.type = 'number';
    positionInput.min = String(editorFirstPosition(book));
    positionInput.step = '1';
    positionInput.value = String(position.index);
    positionInput.setAttribute('aria-label', `${positionUnit(book.type)} עבור ${book.title}`);
    tocButton.type = 'button';
    tocButton.className = 'position-toc-button secondary';
    tocButton.textContent = '☰';
    tocButton.dataset.tooltip = 'בחר מיקום מתוכן העניינים';
    tocButton.setAttribute('aria-label', 'בחר מיקום מתוכן העניינים');
    remove.type = 'button';
    remove.className = 'remove-position icon-button';
    remove.textContent = '×';
    remove.dataset.tooltip = 'מחק מבואה זו';
    remove.setAttribute('aria-label', 'מחק מבואה זו');
    tocSelect.className = 'position-toc-select hidden';
    tocSelect.setAttribute('aria-label', `תוכן עניינים עבור ${book.title}`);
    positionInput.addEventListener('input', () => {
      position.index = editorNormalizeIndex(book, positionInput.value);
      delete position.ref;
      book.index = book.positions[0]?.index ?? editorFirstPosition(book);
      entry.updateSummary();
      // The form's single bubbling input listener schedules recovery.
    });
    tocButton.addEventListener('click', async () => {
      const generation = editorBackgroundGeneration;
      tocButton.disabled = true;
      tocButton.textContent = '…';
      try {
        const toc = await loadEditorToc(book, () => row.isConnected && cardEditor.open);
        if (!editorWorkIsCurrent(generation) || !row.isConnected || !cardEditor.open) return;
        if (!toc.length) { setCardStatus(`תוכן עניינים אינו זמין עבור “${book.title}”.`); return; }
        fillEditorToc(tocSelect, toc, position.index, book);
        tocSelect.classList.remove('hidden');
        tocSelect.focus();
      } catch (error) {
        if (error.name !== 'AbortError' && editorWorkIsCurrent(generation)) setCardStatus('טעינת תוכן העניינים נכשלה. אפשר לנסות שוב.', true);
      } finally {
        tocButton.disabled = false;
        tocButton.textContent = '☰';
      }
    });
    tocSelect.addEventListener('change', () => {
      if (tocSelect.value.startsWith('alt:')) {
        void expandEditorAlternative(tocSelect, book, position.index);
        return;
      }
      position.index = editorNormalizeIndex(book, tocSelect.value);
      delete position.ref;
      book.index = book.positions[0]?.index ?? editorFirstPosition(book);
      positionInput.value = String(position.index);
      entry.updateSummary();
    });
    remove.addEventListener('click', () => {
      const index = book.positions.indexOf(position);
      if (index < 0 || book.positions.length <= 1) return;
      book.positions.splice(index, 1);
      book.index = book.positions[0]?.index ?? editorFirstPosition(book);
      entry.update();
      persistCardEditorRecovery();
      setCardStatus(`המיקום הוסר מ“${book.title}”.`);
    });
    row.append(positionInput, tocButton, remove, tocSelect);
    return { element: row, input: positionInput, remove };
  }

  function createEditorBookRow(book) {
    const card = cardBookTemplate.content.firstElementChild.cloneNode(true);
    const moveUp = card.querySelector('.move-book-up');
    const moveDown = card.querySelector('.move-book-down');
    const mode = card.querySelector('.position-mode-select');
    const positionInputs = card.querySelector('.position-inputs');
    const urlElement = card.querySelector('.book-url');
    const linkLine = document.createElement('span');
    const positionsLine = document.createElement('span');
    linkLine.className = 'book-direct-link';
    linkLine.dataset.i18nSkip = '';
    linkLine.textContent = editorBookUrl(book);
    linkLine.dataset.tooltip = linkLine.textContent;
    positionsLine.className = 'book-position-summary';
    urlElement.replaceChildren(linkLine, positionsLine);
    const entry = { element: card, positions: new Map() };
    entry.updateSummary = () => {
      const summary = `מיקומים: ${book.positions.map((position) => editorNormalizeIndex(book, position.index)).join(', ')}`;
      if (positionsLine.textContent !== summary) positionsLine.textContent = summary;
    };
    const applyMode = () => {
      const fixed = book.positionMode !== 'last';
      card.querySelectorAll('.fixed-position-control').forEach((item) => item.classList.toggle('hidden', !fixed));
      card.querySelector('.duplicate-book-position').classList.toggle('hidden', !fixed);
    };
    card.querySelector('.book-title').textContent = book.title;
    card.querySelector('.positions-label').textContent = positionUnit(book.type);
    moveUp.setAttribute('aria-label', `העבר את “${book.title}” למעלה`);
    moveDown.setAttribute('aria-label', `העבר את “${book.title}” למטה`);
    moveUp.addEventListener('click', () => moveEditorBook(book, editingCardBooks.indexOf(book) - 1));
    moveDown.addEventListener('click', () => moveEditorBook(book, editingCardBooks.indexOf(book) + 1));
    mode.addEventListener('change', () => {
      book.positionMode = mode.value === 'last' ? 'last' : 'fixed';
      applyMode();
    });
    card.addEventListener('dragstart', (event) => {
      draggingEditorBookIndex = editingCardBooks.indexOf(book);
      card.classList.add('dragging');
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(draggingEditorBookIndex));
      }
    });
    card.addEventListener('dragover', (event) => { event.preventDefault(); card.classList.add('drag-over'); });
    card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
    card.addEventListener('drop', (event) => {
      event.preventDefault();
      const from = draggingEditorBookIndex ?? Number(event.dataTransfer?.getData('text/plain'));
      const moved = editingCardBooks[from];
      if (moved) moveEditorBook(moved, editingCardBooks.indexOf(book));
      draggingEditorBookIndex = null;
      card.classList.remove('drag-over');
    });
    card.addEventListener('dragend', () => {
      draggingEditorBookIndex = null;
      card.classList.remove('dragging', 'drag-over');
    });
    card.querySelector('.remove-book').addEventListener('click', () => {
      const index = editingCardBooks.indexOf(book);
      if (index < 0) return;
      const previousBooks = [...editingCardBooks];
      editingCardBooks.splice(index, 1);
      remapEditingCardLayoutRules(previousBooks);
      renderEditorBooks();
    });
    card.querySelector('.duplicate-book-position').addEventListener('click', () => {
      if (book.positions.length >= CARD_MAX_POSITIONS_PER_BOOK) {
        setCardStatus(`אפשר להוסיף עד ${CARD_MAX_POSITIONS_PER_BOOK} מיקומים לספר.`, true);
        return;
      }
      const last = book.positions.at(-1)?.index ?? editorFirstPosition(book);
      book.positions.push({ index: editorNormalizeIndex(book, last) });
      entry.update();
      persistCardEditorRecovery();
      setCardStatus(`נוסף מיקום נוסף עבור “${book.title}”. בחר את המיקום הרצוי.`);
    });
    entry.update = () => {
      const bookIndex = editingCardBooks.indexOf(book);
      card.dataset.bookIndex = String(bookIndex);
      moveUp.disabled = bookIndex === 0;
      moveDown.disabled = bookIndex === editingCardBooks.length - 1;
      card.classList.toggle('has-multiple-positions', book.positions.length > 1);
      const details = `${bookTypeLabel(book.type)} · ` +
        (numericBookId(book.id) === null ? 'פתיחה לפי שם' : `ID ${book.id}`) +
        (book.path ? ` · ${book.path}` : '') +
        (book.positions.length > 1 ? ` · ${book.positions.length} מיקומים` : '');
      const detailsElement = card.querySelector('.book-details');
      if (detailsElement.textContent !== details) detailsElement.textContent = details;
      mode.value = book.positionMode === 'last' ? 'last' : 'fixed';
      applyMode();
      const livePositions = new Set(book.positions);
      for (const [position, positionRow] of entry.positions) {
        if (!livePositions.has(position)) { positionRow.element.remove(); entry.positions.delete(position); }
      }
      book.positions.forEach((position, index) => {
        let positionRow = entry.positions.get(position);
        if (!positionRow) {
          positionRow = createEditorPositionRow(book, position, entry);
          entry.positions.set(position, positionRow);
        }
        positionRow.remove.classList.toggle('hidden', book.positions.length === 1);
        if (positionInputs.children[index] !== positionRow.element) {
          positionInputs.insertBefore(positionRow.element, positionInputs.children[index] || null);
        }
      });
      entry.updateSummary();
    };
    return entry;
  }

  function renderEditorBooks() {
    cardBooksCount.textContent = String(editingCardBooks.length);
    const liveBooks = new Set(editingCardBooks);
    for (const [book, entry] of editorBookRows) {
      if (!liveBooks.has(book)) { entry.element.remove(); editorBookRows.delete(book); }
    }
    editingCardBooks.forEach((book, bookIndex) => {
      let entry = editorBookRows.get(book);
      if (!entry) { entry = createEditorBookRow(book); editorBookRows.set(book, entry); }
      entry.update();
      if (cardBooks.children[bookIndex] !== entry.element) cardBooks.insertBefore(entry.element, cardBooks.children[bookIndex] || null);
    });
    renderCardLayoutRules();
    if (!editingCardBooks.length) setCardStatus('עדיין לא נוספו ספרים לכרטיס.');
    else if (cardEditorStatus.textContent === 'עדיין לא נוספו ספרים לכרטיס.') setCardStatus('');
    persistCardEditorRecovery();
  }


  function updateCardDraftNotice() {
    const count = suspendedCardDrafts.length;
    cardDraftsNotice.classList.toggle('hidden', count === 0);
    cardDraftsMessage.textContent = count === 1
      ? 'טיוטת עריכה אחת מושהית נשמרה.'
      : `${count} טיוטות עריכה מושהות נשמרו.`;
  }

  function cardEditorDraftSignature(draft = captureCardEditorDraft()) {
    if (!draft) return null;
    return JSON.stringify({
      cardId: draft.cardId || null,
      books: draft.books || [],
      name: draft.name || '',
      conflictDefault: draft.conflictDefault || 'ask',
      layoutRules: draft.layoutRules || [],
      links: draft.links || '',
      bookName: draft.bookName || ''
    });
  }

  function setHostUnsavedChanges(hasChanges) {
    if (desiredUnsavedChangesState !== Boolean(hasChanges)) unsavedChangesRetryAttempts = 0;
    desiredUnsavedChangesState = Boolean(hasChanges);
    clearTimeout(unsavedChangesRetryTimer);
    unsavedChangesRetryTimer = null;
    if (unsavedChangesRequest) return unsavedChangesRequest;
    if (unsavedChangesState === desiredUnsavedChangesState) return Promise.resolve();
    unsavedChangesRequest = Promise.resolve().then(async () => {
      let failed = false;
      try {
        while (unsavedChangesState !== desiredUnsavedChangesState) {
          const sent = desiredUnsavedChangesState;
          try {
            unwrapHostResponse(await window.Otzaria.call('ui.setUnsavedChanges', {
              hasChanges: sent,
              ...(sent ? { message: window.HomeI18n?.language === 'en'
                ? 'Unsaved card edits will be lost.'
                : 'שינויים שלא נשמרו בכרטיס יאבדו.' } : {})
            }));
            unsavedChangesState = sent;
            unsavedChangesRetryAttempts = 0;
          } catch (error) {
            failed = true;
            console.warn('[home-page] Could not update unsaved-changes flag', error);
            break;
          }
        }
      } finally {
        unsavedChangesRequest = null;
        // One bounded retry timer. Local synchronous recovery remains the
        // authoritative fallback when the optional host flag is unavailable.
        if (failed && unsavedChangesRetryAttempts < 2 && unsavedChangesState !== desiredUnsavedChangesState && !pluginSuspended && document.visibilityState !== 'hidden') {
          unsavedChangesRetryAttempts += 1;
          unsavedChangesRetryTimer = setTimeout(() => {
            unsavedChangesRetryTimer = null;
            void setHostUnsavedChanges(desiredUnsavedChangesState);
          }, 2000);
        }
      }
    });
    return unsavedChangesRequest;
  }

  function refreshCardEditorUnsavedState(draft) {
    if (cardEditorBaselineSignature === null || !draft) return;
    void setHostUnsavedChanges(cardEditorDraftSignature(draft) !== cardEditorBaselineSignature);
  }

  function establishCardEditorBaseline({ dirty = false } = {}) {
    cardEditorBaselineSignature = dirty ? '__restored_unsaved_draft__' : cardEditorDraftSignature();
    void setHostUnsavedChanges(dirty);
  }

  function captureCardEditorDraft({ allowClosed = false } = {}) {
    if (!cardEditor.open && !(allowClosed && currentCardDraftId && cardEditorBaselineSignature !== null)) return null;
    if (!currentCardDraftId) currentCardDraftId = `new:${makeCardId()}`;
    // A single immutable snapshot per flush, shared by recovery and the dirty
    // comparison. Neither path clones the book array again.
    return cloneData({
      draftId: currentCardDraftId,
      original: editorOriginalCard,
      cardId: editingCardId,
      books: editingCardBooks,
      name: cardName.value,
      conflictDefault: cardConflictDefault.value,
      layoutRules: editingCardLayoutRules,
      links: cardLinks.value,
      bookName: cardBookSearch.value,
      title: cardEditorTitle.textContent
    });
  }

  function writeCardRecoveryList(list) {
    if (list.length > CARD_EDITOR_DRAFT_LIMIT) throw new Error(`ניתן לשמור עד ${CARD_EDITOR_DRAFT_LIMIT} טיוטות. יש לשמור או לסגור טיוטה קיימת.`);
    const serialized = JSON.stringify(list);
    if (serialized.length * 2 > CARD_EDITOR_DRAFT_MAX_BYTES) {
      throw new Error('טיוטות העריכה גדולות מדי לשחזור אוטומטי. יש לשמור כרטיסים או לסגור טיוטות קיימות.');
    }
    if (serialized !== lastCardRecoverySerialized) {
      sessionStorage.setItem(CARD_EDITOR_DRAFTS_KEY, serialized);
      lastCardRecoverySerialized = serialized;
    }
  }

  function reportCardRecoveryError(error) {
    console.warn('[home-page] Could not save editor recovery', error);
    setCardStatus(error?.name === 'QuotaExceededError'
      ? 'אין די מקום לשחזור אוטומטי של הטיוטה. יש לשמור את הכרטיס לפני יציאה; הטיוטות הקודמות לא נמחקו.'
      : (error?.message || 'שמירת הטיוטה לשחזור נכשלה. יש לשמור את הכרטיס לפני יציאה.'), true);
  }

  function persistSuspendedCardDrafts() {
    try {
      writeCardRecoveryList(suspendedCardDrafts);
      updateCardDraftNotice();
      return true;
    } catch (error) {
      reportCardRecoveryError(error);
      updateCardDraftNotice();
      return false;
    }
  }

  function clearCardRecoveryTimers() {
    clearTimeout(cardRecoveryTimer);
    clearTimeout(cardRecoveryMaxTimer);
    cardRecoveryTimer = null;
    cardRecoveryMaxTimer = null;
    cardRecoveryPending = false;
  }

  function flushCardEditorRecovery() {
    clearCardRecoveryTimers();
    const draft = captureCardEditorDraft({ allowClosed: true });
    if (!draft) return null;
    try {
      const list = [...suspendedCardDrafts.filter((item) => item.draftId !== draft.draftId), draft];
      writeCardRecoveryList(list);
      refreshCardEditorUnsavedState(draft);
      return draft;
    } catch (error) {
      reportCardRecoveryError(error);
      return false;
    }
  }

  function persistCardEditorRecovery() {
    if (!cardEditor.open || cardEditorBaselineSignature === null) return;
    // Mark dirty immediately without copying every book on each keystroke.
    // Reverting exactly to the baseline clears the flag at the next flush.
    void setHostUnsavedChanges(true);
    clearTimeout(cardRecoveryTimer);
    cardRecoveryTimer = setTimeout(flushCardEditorRecovery, CARD_EDITOR_RECOVERY_DELAY_MS);
    if (!cardRecoveryPending) {
      cardRecoveryPending = true;
      cardRecoveryMaxTimer = setTimeout(flushCardEditorRecovery, CARD_EDITOR_RECOVERY_MAX_WAIT_MS);
    }
  }

  function loadCardEditorDrafts() {
    try {
      const raw = sessionStorage.getItem(CARD_EDITOR_DRAFTS_KEY) || '[]';
      const parsed = JSON.parse(raw);
      suspendedCardDrafts = Array.isArray(parsed)
        ? parsed.filter((draft) => draft && typeof draft === 'object' && Array.isArray(draft.books))
        : [];
      lastCardRecoverySerialized = raw;
    } catch (error) {
      suspendedCardDrafts = [];
      reportCardRecoveryError(error);
    }
    updateCardDraftNotice();
  }

  function stashCurrentCardDraft() {
    const draft = flushCardEditorRecovery();
    if (draft === false) return false;
    if (!draft) return true;
    const next = suspendedCardDrafts.filter((item) =>
      item.draftId !== draft.draftId && (!draft.cardId || item.cardId !== draft.cardId));
    next.push(draft);
    try { writeCardRecoveryList(next); }
    catch (error) { reportCardRecoveryError(error); return false; }
    suspendedCardDrafts = next;
    updateCardDraftNotice();
    return true;
  }


  function restoreCardEditorDraft(draft) {
    if (!draft) return false;
    if (!editorDataWithinLimits(draft.books, draft.layoutRules)) {
      if (!suspendedCardDrafts.some((existing) => existing.draftId === draft.draftId)) suspendedCardDrafts.push(draft);
      persistSuspendedCardDrafts();
      return false;
    }
    clearCardRecoveryTimers();
    cancelEditorBackgroundWork();
    cardEditorBaselineSignature = null;
    currentCardDraftId = draft.draftId || `new:${makeCardId()}`;
    editingCardId = draft.cardId || null;
    editorOriginalCard = draft.original ?? null;
    document.getElementById('card-conflict').classList.add('hidden');
    editingCardBooks = (draft.books || []).map(sanitizeCardBook).filter(Boolean);
    cardName.value = String(draft.name || '');
    cardConflictDefault.value = ['ask', 'skip', 'move', 'reopen'].includes(draft.conflictDefault)
      ? draft.conflictDefault
      : 'ask';
    editingConflictDefault = cardConflictDefault.value;
    editingCardLayoutRules = cloneData(draft.layoutRules || []);
    normalizeEditingCardLayoutRules();
    renderCardLayoutRules();
    cardLinks.value = String(draft.links || '');
    cardBookSearch.value = String(draft.bookName || '');
    cardEditorTitle.textContent = String(
      draft.title || (editingCardId ? 'עריכת כרטיס' : 'כרטיס חדש')
    );
    deleteCardButton.classList.toggle('hidden', !editingCardId);
    setCardNameError('');
    setCardStatus('');
    renderEditorBooks();
    if (!cardEditor.open) cardEditor.showModal();
    establishCardEditorBaseline({ dirty: true });
    flushCardEditorRecovery();
    setTimeout(() => cardName.focus(), 0);
    return true;
  }

  function openCardEditor(card = null, initialBooks = []) {
    if (!editorDataWithinLimits(card?.books || initialBooks, card?.layoutRules)) return false;
    if (suspendedCardDrafts.filter((draft) => !card?.id || draft.cardId !== card.id).length >= CARD_EDITOR_DRAFT_LIMIT) {
      setCardStatus(`אפשר לשמור עד ${CARD_EDITOR_DRAFT_LIMIT} טיוטות. יש לשמור או לסגור טיוטה קיימת לפני פתיחת כרטיס נוסף.`, true);
      return false;
    }
    flushCardEditorRecovery();
    clearCardRecoveryTimers();
    cancelEditorBackgroundWork();
    cardEditorBaselineSignature = null;
    editingCardId = card?.id || null;
    editorOriginalCard = card ? JSON.stringify(card) : null;
    document.getElementById('card-conflict').classList.add('hidden');
    currentCardDraftId = editingCardId ? `card:${editingCardId}` : `new:${makeCardId()}`;
    editingCardBooks = (card?.books || initialBooks).map(sanitizeCardBook).filter(Boolean);
    cardEditorTitle.textContent = card ? 'עריכת כרטיס' : 'כרטיס חדש';
    cardName.value = card?.name || '';
    cardBookSearch.value = '';
    cardLinks.value = '';
    editingConflictDefault = card?.conflictDefault || 'ask';
    cardConflictDefault.value = editingConflictDefault;
    editingCardLayoutRules = sanitizeCardLayoutRules(card?.layoutRules, editingCardBooks.length);
    advancedCardOptions.classList.add('hidden');
    advancedCardOptionsButton.setAttribute('aria-expanded', 'false');
    deleteCardButton.classList.toggle('hidden', !card);
    setCardNameError('');
    setCardStatus('');
    hideCardSuggestions();
    renderEditorBooks();

    editorOpenBooks = [];
    const generation = editorBackgroundGeneration;
    void getOpenBooks().then((books) => {
      if (editorWorkIsCurrent(generation)) editorOpenBooks = books;
    }).catch(() => {});

    if (!cardEditor.open) cardEditor.showModal();
    cardEditorBaselineSignature = cardEditorDraftSignature();
    void setHostUnsavedChanges(false);
    flushCardEditorRecovery();
    setTimeout(() => cardName.focus(), 0);
    return true;
  }

  function normalizeToolbarCardQuery(value) {
    return String(value || '')
      .normalize('NFKC')
      .replace(/[\u0591-\u05C7]/g, '')
      .replace(/[״”]/g, '"')
      .replace(/[׳’]/g, "'")
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleLowerCase('he');
  }

  function toolbarBookFromEvent(payload) {
    if (!payload || typeof payload !== 'object') return null;

    const title = String(
      payload.currentBook || payload.currentBookId || ''
    ).trim();
    const bookId = String(
      payload.currentBookId || payload.currentBook || ''
    ).trim();
    const type = String(payload.currentType || 'text')
      .trim()
      .toLocaleLowerCase('en');
    const rawIndex = Number(payload.currentIndex);
    const index = Number.isFinite(rawIndex)
      ? Math.max(0, Math.trunc(rawIndex))
      : 0;
    const ref = String(payload.currentRef || '').trim();

    const raw = {
      id: payload.currentId,
      bookId,
      title: title || bookId || 'ספר',
      type,
      source: String(payload.currentSource || '').trim(),
      external: payload.currentExternal || payload.external,
      index,
      positionMode: 'fixed',
      positions: [{
        index,
        ...(ref ? { ref } : {})
      }],
      ...(ref ? { ref } : {})
    };

    return sanitizeCardBook(raw);
  }

  function toolbarBookLocationText(book) {
    const position = book?.positions?.[0] || {
      index: book?.index ?? 0,
      ref: book?.ref
    };
    const ref = String(position?.ref || book?.ref || '').trim();
    if (ref) return ref;
    return `${positionUnit(book?.type)} ${Number(position?.index) || 0}`;
  }

  function addToolbarBookToEditor(book) {
    if (Array.isArray(book)) {
      const plan = planCollectedBooks(editingCardBooks, book);
      if (!plan) { setCardStatus(t('הבחירה הגיעה למגבלת הכרטיס.'), true); return false; }
      editingCardBooks = plan.books;
      renderEditorBooks();
      persistCardEditorRecovery();
      setCardStatus(t('מקורות חדשים בעורך') + ' ' + plan.added + ' · ' + t('הכרטיס ישתנה רק לאחר לחיצה על שמור.'));
      return true;
    }
    const normalized = sanitizeCardBook(book);
    if (!normalized) return false;

    const targetPosition = normalized.positions?.[0]?.index ?? normalized.index ?? 0;
    const duplicate = editingCardBooks.some((existing) => {
      if (existing.positionMode === 'last' || !sameCardBook(existing, normalized)) return false;
      return (existing.positions || [{ index: existing.index }]).some(
        (position) => Number(position?.index ?? 0) === Number(targetPosition)
      );
    });

    if (duplicate) {
      setCardStatus(
        `המבואה של „${normalized.title}” במיקום זה כבר נמצאת בכרטיס.`,
        true
      );
      return false;
    }

    // A fixed source must not disappear behind a last-read rule. Keep that
    // rule (and its layout index) intact, and add a separate fixed entry.
    const fixed = editingCardBooks.find(item => item.positionMode !== 'last' && sameCardBook(item, normalized));
    if (fixed) {
      if (fixed.positions.length >= CARD_MAX_POSITIONS_PER_BOOK) {
        setCardStatus(`אפשר להוסיף עד ${CARD_MAX_POSITIONS_PER_BOOK} מיקומים לספר.`, true);
        return false;
      }
      fixed.positions.push({ ...normalized.positions[0] });
    } else {
      if (editingCardBooks.length >= CARD_MAX_BOOKS) {
        setCardStatus(`אפשר להוסיף עד ${CARD_MAX_BOOKS} ספרים לכרטיס.`, true);
        return false;
      }
      editingCardBooks.push(normalized);
    }
    renderEditorBooks();
    persistCardEditorRecovery();
    setCardStatus(
      `„${normalized.title}” נוסף לעורך במיקום ${toolbarBookLocationText(normalized)}. שמור כדי לעדכן את הכרטיס.`
    );
    return true;
  }

  function closeToolbarCardPicker() {
    if (toolbarCardDialog.open) toolbarCardDialog.close();
    pendingToolbarBook = null;
    activeToolbarCardIndex = -1;
    toolbarCardSearch.setAttribute('aria-expanded', 'false');
    toolbarCardSearch.removeAttribute('aria-activedescendant');
  }

  function toolbarCardChoices() {
    const choices = [];
    const representedCardIds = new Set();

    const currentDraft = captureCardEditorDraft();
    if (currentDraft) {
      choices.push({
        kind: 'current',
        id: currentDraft.draftId,
        cardId: currentDraft.cardId,
        name: String(currentDraft.name || '').trim() || 'כרטיס חדש ללא שם',
        books: currentDraft.books,
        badge: 'נמצא בעריכה'
      });
      if (currentDraft.cardId) representedCardIds.add(currentDraft.cardId);
    }

    for (const draft of suspendedCardDrafts.slice().reverse()) {
      if (currentDraft && draft.draftId === currentDraft.draftId) continue;
      choices.push({
        kind: 'draft',
        id: draft.draftId,
        cardId: draft.cardId,
        name: String(draft.name || '').trim() || 'כרטיס חדש ללא שם',
        books: draft.books,
        badge: 'טיוטה מושהית'
      });
      if (draft.cardId) representedCardIds.add(draft.cardId);
    }

    for (const card of cards) {
      if (!representedCardIds.has(card.id)) {
        choices.push({
          kind: 'card',
          id: card.id,
          cardId: card.id,
          name: card.name,
          books: card.books,
          badge: ''
        });
      }
    }

    return choices;
  }

  function renderToolbarCardChoices() {
    const query = normalizeToolbarCardQuery(toolbarCardSearch.value);
    const choices = toolbarCardChoices();
    const duplicates = duplicateNames(choices);
    const matches = choices.filter((choice) =>
      !query || normalizeToolbarCardQuery(choice.name).includes(query)
    );

    toolbarCardList.replaceChildren();
    toolbarCardEmpty.classList.toggle('hidden', matches.length > 0);

    for (const choice of matches) {
      const button = document.createElement('button');
      const title = document.createElement('span');

      button.type = 'button';
      button.dataset.choiceKind = choice.kind;
      button.dataset.choiceId = choice.id;
      if (choice.cardId) button.dataset.cardId = choice.cardId;

      title.dataset.i18nSkip = 'true';
      title.textContent = duplicates.has(choice.name) ? cardDetail(choice) : choice.name;
      if (Array.isArray(pendingToolbarBook)) {
        const plan = planCollectedBooks(choice.books, pendingToolbarBook);
        title.textContent += ' · ' + (plan ? t('תוספות') + ' ' + plan.added : t('הבחירה הגיעה למגבלת הכרטיס.'));
        button.disabled = !plan || !plan.added;
      }
      button.append(title);

      if (choice.badge) {
        const badge = document.createElement('span');
        badge.className = 'editing-badge';
        badge.textContent = choice.badge;
        button.append(badge);
      }

      button.addEventListener('click', () => {
        void openCardFromToolbar(choice);
      });

      toolbarCardList.append(button);
    }

    activeToolbarCardIndex = syncComboboxActiveOption(
      toolbarCardSearch,
      toolbarCardList,
      Math.min(activeToolbarCardIndex, matches.length - 1),
      'toolbar-card-option'
    );
  }

  function openToolbarCardPicker(book) {
    pendingToolbarBook = book;
    toolbarBookDetails.textContent = Array.isArray(book)
      ? book.map(item => item.title + ' · ' + toolbarBookLocationText(item)).join('\n') +
        '\n' + t('הכרטיס ישתנה רק לאחר לחיצה על שמור.')
      : `הספר „${book.title}” במיקום ${toolbarBookLocationText(book)} יתווסף לעורך בלבד. ` +
      'הכרטיס ישתנה רק לאחר לחיצה על שמור.';
    toolbarCardSearch.value = '';
    activeToolbarCardIndex = -1;
    renderToolbarCardChoices();
    if (!toolbarCardDialog.open) toolbarCardDialog.showModal();
    setTimeout(() => { if (toolbarCardDialog.open) toolbarCardSearch.focus(); }, 0);
  }

  async function openCardFromToolbar(choice) {
    const book = pendingToolbarBook;
    if (!book) return;

    if (toolbarCardDialog.open) toolbarCardDialog.close();
    pendingToolbarBook = null;
    activeToolbarCardIndex = -1;

    if (choice.kind === 'current') {
      addToolbarBookToEditor(book);
      return;
    }

    if (cardEditor.open) {
      if (!stashCurrentCardDraft()) return;
      cardEditor.close();
    }

    if (choice.kind === 'draft') {
      const selectedIndex = suspendedCardDrafts.findIndex(
        (draft) => draft.draftId === choice.id
      );
      if (selectedIndex < 0) {
        showPluginSnack('הטיוטה שנבחרה אינה זמינה עוד.');
        return;
      }

      const [draft] = suspendedCardDrafts.splice(selectedIndex, 1);
      persistSuspendedCardDrafts();
      if (restoreCardEditorDraft(draft)) addToolbarBookToEditor(book);
      return;
    }

    const card = cards.find((item) => item.id === choice.cardId);
    if (!card) {
      showPluginSnack('הכרטיס שנבחר אינו זמין עוד.');
      return;
    }

    if (openCardEditor(card)) addToolbarBookToEditor(book);
  }

  function createCardFromToolbar(book) {
    if (cardEditor.open) {
      if (!stashCurrentCardDraft()) return;
      cardEditor.close();
    }
    if (Array.isArray(book)) {
      const plan = planCollectedBooks([], book);
      if (!plan || !openCardEditor(null, plan.books)) return;
      establishCardEditorBaseline({ dirty:true });
      setCardStatus(t('מקורות חדשים בעורך') + ' ' + plan.added);
      return;
    }
    if (!openCardEditor(null, [book])) return;
    establishCardEditorBaseline({ dirty:true });
    setCardStatus(
      `„${book.title}” נוסף לכרטיס החדש במיקום ${toolbarBookLocationText(book)}.`
    );
  }

  async function handleCardToolbarItemClick(payload) {
    const supportedItems = new Set([
      'book-home-add-existing-card',
      'book-home-create-card-from-book'
    ]);

    if (!supportedItems.has(payload?.itemId)) return;
    if (toolbarActionInProgress || (cardEditor.open && document.getElementById('saveGroupButton').disabled)) return;

    toolbarActionInProgress = true;
    try {
      if (cardsLoadPromise) {
        try {
          await cardsLoadPromise;
        } catch {}
      }

      const book = toolbarBookFromEvent(payload);
      if (!book) {
        showPluginSnack('לא ניתן לזהות את הספר הפתוח. נסה לעבור לספר וללחוץ שוב.');
        return;
      }

      if (payload.itemId === 'book-home-create-card-from-book') {
        closeToolbarCardPicker();
        createCardFromToolbar(book);
        return;
      }

      const hasChoices =
        cardEditor.open ||
        suspendedCardDrafts.length > 0 ||
        cards.length > 0;

      if (!hasChoices) {
        closeToolbarCardPicker();
        createCardFromToolbar(book);
        setCardStatus(
          'עדיין אין כרטיסים שמורים. נפתח עורך ליצירת כרטיס חדש מהספר הזה.'
        );
        return;
      }

      openToolbarCardPicker(book);
    } finally {
      toolbarActionInProgress = false;
    }
  }


  function closeCardEditor({ restoreSuspended = true } = {}) {
    flushCardEditorRecovery();
    cancelEditorBackgroundWork();
    if (cardEditor.open) cardEditor.close();
    const editorMessage = document.getElementById('card-draft-status');
    if (cardsStatus.textContent === editorMessage.textContent) cardsStatus.textContent = '';
    editorMessage.textContent = '';
    cardEditorBaselineSignature = null;
    void setHostUnsavedChanges(false);
    suspendedCardDrafts = suspendedCardDrafts.filter((draft) => draft.draftId !== currentCardDraftId);
    editingCardId = null;
    currentCardDraftId = null;
    editingCardBooks = [];
    editorBookRows.clear();
    editorLayoutRows.clear();
    cardBooks.replaceChildren();
    cardLayoutRules.replaceChildren();
    editorOpenBooks = [];
    cardSearchSequence += 1;
    hideCardSuggestions();

    if (restoreSuspended && suspendedCardDrafts.length) {
      const draft = suspendedCardDrafts.pop();
      persistSuspendedCardDrafts();
      restoreCardEditorDraft(draft);
    } else {
      persistSuspendedCardDrafts();
    }
  }

  function normalizedEditorCardName(value) {
    return String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('he');
  }

  function editorCardNameExists(name, ignoreId = editingCardId) {
    const normalized = normalizedEditorCardName(name);
    return cards.some((card) =>
      card.id !== ignoreId && normalizedEditorCardName(card.name) === normalized
    );
  }

  function suggestedEditorCardName(name) {
    const base = String(name || '').trim() || 'כרטיס';
    for (let index = 2; index < 1000; index += 1) {
      const candidate = `${base} (${index})`;
      if (!editorCardNameExists(candidate)) return candidate;
    }
    return `${base} חדש`;
  }

  function askEditorCardNameConflict(name) {
    const resumeEditor = cardEditor.open;
    if (resumeEditor) cardEditor.close();

    cardNameConflictMessage.textContent =
      `כבר קיים כרטיס בשם “${name}”.\nאפשר לבחור שם אחר, ליצור כרטיס נוסף באותו שם, או לבטל.`;
    cardNameConflictInput.value = suggestedEditorCardName(name);
    cardNameConflictError.textContent = '';
    cardNameConflictError.classList.add('hidden');

    return new Promise((resolve) => {
      const finish = (result) => {
        cardNameConflictCancel.removeEventListener('click', cancel);
        cardNameConflictKeep.removeEventListener('click', keep);
        cardNameConflictRename.removeEventListener('click', rename);
        cardNameConflictInput.removeEventListener('keydown', keydown);
        cardNameConflictDialog.removeEventListener('cancel', dialogCancel);
        if (cardNameConflictDialog.open) cardNameConflictDialog.close();
        if (resumeEditor && !cardEditor.open) cardEditor.showModal();
        resolve(result);
      };
      const cancel = () => finish(null);
      const keep = () => finish(name);
      const rename = () => {
        const candidate = cardNameConflictInput.value.trim();
        const error = !candidate
          ? 'יש להזין שם אחר לכרטיס.'
          : editorCardNameExists(candidate)
            ? 'גם השם הזה כבר קיים. יש לבחור שם אחר.'
            : '';
        cardNameConflictError.textContent = error;
        cardNameConflictError.classList.toggle('hidden', !error);
        if (error) {
          cardNameConflictInput.focus();
          return;
        }
        finish(candidate);
      };
      const keydown = (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        rename();
      };
      const dialogCancel = (event) => {
        event.preventDefault();
        cancel();
      };

      cardNameConflictCancel.addEventListener('click', cancel);
      cardNameConflictKeep.addEventListener('click', keep);
      cardNameConflictRename.addEventListener('click', rename);
      cardNameConflictInput.addEventListener('keydown', keydown);
      cardNameConflictDialog.addEventListener('cancel', dialogCancel);
      cardNameConflictDialog.showModal();
      setTimeout(() => cardNameConflictInput.select(), 0);
    });
  }

  function showPendingEditorInput(title, message, focusTarget) {
    const resumeEditor = cardEditor.open;
    if (resumeEditor) cardEditor.close();
    cardPendingTitle.textContent = title;
    cardPendingMessage.textContent = message;

    const finish = () => {
      cardPendingOk.removeEventListener('click', finish);
      cardPendingDialog.removeEventListener('cancel', cancel);
      if (cardPendingDialog.open) cardPendingDialog.close();
      if (resumeEditor && !cardEditor.open) cardEditor.showModal();
      setTimeout(() => focusTarget?.focus(), 0);
    };
    const cancel = (event) => {
      event.preventDefault();
      finish();
    };

    cardPendingOk.addEventListener('click', finish);
    cardPendingDialog.addEventListener('cancel', cancel);
    cardPendingDialog.showModal();
  }

  function askEmptyEditorCard(card) {
    const resumeEditor = cardEditor.open;
    if (resumeEditor) cardEditor.close();
    cardEmptyMessage.textContent =
      (window.HomeI18n?.language === 'en' ? `“${card.name}” has no books or entries. ` : `הכרטיס “${card.name}” נשאר ללא ספרים או מבואות. `) +
      t('אפשר להעביר את הכרטיס לסל המחזור או להמשיך בעריכה.');

    return new Promise((resolve) => {
      const finish = (result) => {
        cardEmptyContinue.removeEventListener('click', continueEditing);
        cardEmptyDelete.removeEventListener('click', deleteEmpty);
        cardEmptyDialog.removeEventListener('cancel', cancel);
        if (cardEmptyDialog.open) cardEmptyDialog.close();
        if (resumeEditor && !cardEditor.open) cardEditor.showModal();
        resolve(result);
      };
      const continueEditing = () => finish('continue');
      const deleteEmpty = () => finish('delete');
      const cancel = (event) => {
        event.preventDefault();
        finish('continue');
      };

      cardEmptyContinue.addEventListener('click', continueEditing);
      cardEmptyDelete.addEventListener('click', deleteEmpty);
      cardEmptyDialog.addEventListener('cancel', cancel);
      cardEmptyDialog.showModal();
      setTimeout(() => cardEmptyContinue.focus(), 0);
    });
  }

  function setEditorButtonBusy(button, busy, busyText = '') {
    if (!button) return;
    if (busy) {
      if (!button.dataset.originalText) button.dataset.originalText = button.textContent;
      button.disabled = true;
      if (busyText) button.textContent = busyText;
    } else {
      button.disabled = false;
      if (button.dataset.originalText) {
        button.textContent = button.dataset.originalText;
        delete button.dataset.originalText;
      }
    }
  }

  async function addEditorLinks() {
    const generation = editorBackgroundGeneration;
    const lines = cardLinks.value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (!lines.length) {
      setCardStatus('יש להדביק לפחות קישור אחד.', true);
      return;
    }
    if (lines.length > CARD_MAX_BOOKS) {
      setCardStatus(`אפשר להוסיף עד ${CARD_MAX_BOOKS} קישורים בפעולה אחת. הקישורים נשארו בתיבה.`, true);
      return;
    }

    const button = document.getElementById('parseLinksButton');
    setEditorButtonBusy(button, true, 'בודק קישורים…');
    cardEditorForm.setAttribute('aria-busy', 'true');
    setCardStatus(`בודק ${lines.length} קישורים…`);

    try {
      const parsedBooks = [];
      for (const line of lines) {
        if (!editorWorkIsCurrent(generation) || !cardEditor.open) return;
        let url;
        try {
          url = new URL(line);
        } catch {
          throw new Error(`קישור לא תקין: ${line}`);
        }

        if (url.protocol !== 'otzaria:' || url.hostname !== 'open') {
          throw new Error(`הקישור אינו קישור פתיחה נתמך של אוצריא: ${line}`);
        }

        const parts = url.pathname.split('/').filter(Boolean);
        if (parts.length !== 2 || !['book', 'pdf'].includes(parts[0])) {
          throw new Error(`מבנה קישור לא נתמך: ${line}`);
        }

        const id = numericBookId(parts[1]);
        if (id === null) throw new Error(`ID לא תקין בקישור: ${line}`);
        const type = parts[0] === 'pdf' ? 'pdf' : 'text';

        let metadata = {};
        try {
          metadata = unwrapHostResponse(
            await window.Otzaria.call('library.getBookMetadata', { id, type })
          ) || {};
        } catch {}

        if (!editorWorkIsCurrent(generation) || !cardEditor.open) return;

        const book = sanitizeCardBook({
          ...metadata,
          id,
          type,
          bookId: String(metadata.bookId || parts[1]),
          title: String(metadata.title || metadata.bookId || `ספר ${id}`)
        });
        if (!book) continue;

        const indexParam = url.searchParams.get('index');
        const current = editorCurrentLocation(book);
        const index = indexParam == null || indexParam === ''
          ? current.index
          : editorNormalizeIndex(book, Number(indexParam));

        book.index = index;
        book.positions = [{
          index,
          ...(indexParam == null && current.ref ? { ref: current.ref } : {})
        }];
        parsedBooks.push(book);
      }

      if (!editorWorkIsCurrent(generation) || !cardEditor.open) return;
      const added = appendEditorBooksWithinLimits(parsedBooks);

      cardLinks.value = '';
      renderEditorBooks();
      setCardStatus(`נוספו ${added} קישורים.`);
    } catch (error) {
      if (editorWorkIsCurrent(generation)) setCardStatus(error?.message || 'הוספת הקישורים נכשלה.', true);
    } finally {
      cardEditorForm.removeAttribute('aria-busy');
      setEditorButtonBusy(button, false);
    }
  }






  async function createFromOpenBooks() {
    addCardMenu.classList.add('hidden');
    addCardButton.setAttribute('aria-expanded', 'false');
    try {
      const books = await getOpenBooks();
      if (!openCardEditor(null, books)) return;
      cardEditorStatus.textContent = books.length ? `${books.length} ספרים פתוחים נוספו.` : 'לא נמצאו ספרים פתוחים.';
    } catch (error) {
      cardsStatus.textContent = 'לא ניתן לקרוא את הספרים הפתוחים.';
      console.error('[home-page] Open books capture failed', error);
    }
  }

  function matchOpenBooksToEntries(entries, openBooks) {
    const matches = new Map();
    const used = new Set();
    for (const entry of entries) {
      if (entry.index === null) continue;
      const exact = openBooks.findIndex((candidate, candidateIndex) =>
        !used.has(candidateIndex) &&
        sameCardBook(entry.book, candidate) &&
        Math.max(0, Math.trunc(Number(candidate.index) || 0)) === entry.index
      );
      if (exact >= 0) {
        used.add(exact);
        matches.set(entry, openBooks[exact]);
      }
    }
    for (const entry of entries) {
      if (matches.has(entry)) continue;
      const candidates = openBooks.map((candidate, candidateIndex) => ({
        candidate,
        candidateIndex,
        distance: entry.index === null
          ? 0
          : Math.abs(Math.max(0, Math.trunc(Number(candidate.index) || 0)) - entry.index)
      })).filter((item) => !used.has(item.candidateIndex) && sameCardBook(entry.book, item.candidate))
        .sort((left, right) => left.distance - right.distance);
      if (!candidates.length) continue;
      used.add(candidates[0].candidateIndex);
      matches.set(entry, candidates[0].candidate);
    }
    return matches;
  }

  function conflictChoiceSelect() {
    const select = document.createElement('select');
    for (const [value, label] of [
      ['skip', 'השאר במקום הנוכחי'],
      ['move', 'העבר למיקום שבכרטיס'],
      ['reopen', 'פתח מחדש במיקום שבכרטיס']
    ]) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      select.append(option);
    }
    return select;
  }

  function askCardConflicts(conflicts) {
    return new Promise((resolve) => {
      const dialog = document.createElement('dialog');
      const form = document.createElement('form');
      const title = document.createElement('h2');
      const intro = document.createElement('p');
      const bulk = document.createElement('label');
      const bulkSelect = document.createElement('select');
      const list = document.createElement('div');
      const actions = document.createElement('div');
      const cancel = document.createElement('button');
      const continueButton = document.createElement('button');
      const selects = new Map();
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
        dialog.close();
      };
      dialog.className = 'conflict-dialog';
      form.method = 'dialog';
      title.textContent = conflicts.length === 1 ? 'הספר כבר פתוח' : 'ספרים שכבר פתוחים';
      intro.textContent = 'בחר מה לעשות בספרים שפתוחים במיקום שונה מהמיקום השמור בכרטיס.';
      bulk.className = 'conflict-summary-bulk';
      bulk.append('החל על כל הספרים');
      const bulkPlaceholder = document.createElement('option');
      bulkPlaceholder.value = '';
      bulkPlaceholder.textContent = 'בחר פעולה…';
      bulkSelect.append(bulkPlaceholder);
      for (const [value, label] of [
        ['skip', 'השאר את כולם במקום הנוכחי'],
        ['move', 'העבר את כולם למיקום שבכרטיס'],
        ['reopen', 'פתח מחדש את כולם במיקום שבכרטיס']
      ]) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        bulkSelect.append(option);
      }
      bulkSelect.addEventListener('change', () => {
        if (!bulkSelect.value) return;
        selects.forEach((select) => { select.value = bulkSelect.value; });
      });
      bulk.append(bulkSelect);
      bulk.classList.toggle('hidden', conflicts.length < 2);
      list.className = 'conflict-summary-list';
      for (const conflict of conflicts) {
        const row = document.createElement('div');
        const info = document.createElement('div');
        const rowTitle = document.createElement('div');
        const details = document.createElement('div');
        const select = conflictChoiceSelect();
        row.className = 'conflict-summary-row';
        rowTitle.className = 'conflict-summary-title';
        rowTitle.textContent = conflict.entry.book.title;
        details.className = 'conflict-summary-details';
        details.textContent = `פתוח ב${positionUnit(conflict.entry.book.type)} ${conflict.currentIndex}; בכרטיס שמור ${positionUnit(conflict.entry.book.type)} ${conflict.targetIndex}`;
        info.append(rowTitle, details);
        select.addEventListener('change', () => { bulkSelect.value = ''; });
        selects.set(conflict.entry, select);
        row.append(info, select);
        list.append(row);
      }
      actions.className = 'dialog-actions';
      cancel.type = 'button';
      cancel.className = 'secondary-button';
      cancel.textContent = 'ביטול פתיחת הכרטיס';
      continueButton.type = 'button';
      continueButton.className = 'primary-button';
      continueButton.textContent = 'המשך';
      cancel.addEventListener('click', () => finish(null));
      continueButton.addEventListener('click', () => finish(new Map(
        [...selects.entries()].map(([entry, select]) => [entry, select.value])
      )));
      actions.append(cancel, continueButton);
      form.append(title, intro, bulk, list, actions);
      dialog.append(form);
      document.body.append(dialog);
      dialog.addEventListener('cancel', (event) => { event.preventDefault(); finish(null); });
      dialog.addEventListener('close', () => { if (!settled) resolve(null); dialog.remove(); }, { once: true });
      dialog.showModal();
      continueButton.focus();
    });
  }

  function cardBookOpenPayload(book, index, navigateToPositionIfReused = false) {
    const payload = { navigateToPositionIfReused };
    if (index !== null) payload.index = Math.max(0, Math.trunc(Number(index) || 0));

    // bookUid is the safest identity and is explicitly documented as resolving
    // directly and unambiguously. Do not mix weaker identity fields with it.
    const bookUid = String(book?.bookUid || '').trim();
    if (bookUid) {
      payload.bookUid = bookUid;
      return payload;
    }

    const external = normalizeCardExternalIdentity(book?.external);
    if (external) {
      payload.external = external;
      if (book?.type) payload.type = String(book.type);
      return payload;
    }

    const id = numericBookId(book?.id);
    if (id !== null) {
      payload.id = id;
      if (book?.type) payload.type = String(book.type);
      const source = String(book?.source || '').trim();
      if (source) payload.source = source;
      return payload;
    }

    const bookId = String(book?.bookId || book?.title || '').trim();
    if (bookId) payload.bookId = bookId;
    if (book?.type) payload.type = String(book.type);
    const source = String(book?.source || '').trim();
    if (source) payload.source = source;
    return payload;
  }

  function cardPositionIndex(book, index) {
    const minimum = book?.type === 'pdf' ? 1 : 0;
    const value = Number(index);
    return Number.isSafeInteger(value) && value >= minimum ? value : minimum;
  }

  function cardReaderBook(raw) {
    if (!raw || raw.toolId || raw.isSelf || raw.index == null ||
        !Number.isSafeInteger(Number(raw.index))) return null;
    return sanitizeCardBook({ ...raw, positions: [{ index: Number(raw.index) }] });
  }

  async function readCardReaderState() {
    const state = unwrapHostResponse(await window.Otzaria.call('reader.getCurrentState', {}));
    if (!Array.isArray(state?.openTabs)) throw new Error('מצב הכרטיסיות אינו זמין באוצריא.');
    const tabs = state.openTabs.map((raw, slot) => ({
      slot, raw, book: cardReaderBook(raw)
    }));
    const current = cardReaderBook({
      id: state.currentId, bookUid: state.bookUid, bookId: state.currentBookId,
      title: state.currentBook, type: state.currentType, source: state.currentSource,
      external: state.currentExternal, index: state.currentIndex
    });
    return { tabs, current, currentTabId: state.currentTabId || null };
  }

  function cardLocationMatches(book, index, candidate) {
    return Boolean(candidate && sameCardBook(book, candidate) && candidate.index === index);
  }

  function cardActiveSlot(state, book, index) {
    if (!cardLocationMatches(book, index, state.current)) return null;
    const candidates = state.tabs.filter((tab) => cardLocationMatches(book, index, tab.book));
    const byTabId = state.currentTabId && candidates.find((tab) => tab.raw.tabId === state.currentTabId);
    if (byTabId) return byTabId.slot;
    return candidates.length === 1 ? candidates[0].slot : null;
  }

  async function waitForCardReader(predicate) {
    // A successful bridge response is merely an enqueue acknowledgement.
    // Never send the next state-changing request until the host state settles.
    for (let attempt = 0; attempt < CARD_OPEN_CONFIRM_ATTEMPTS; attempt++) {
      const state = await readCardReaderState();
      const result = predicate(state);
      if (result != null && result !== false) return { state, result };
      if (attempt + 1 < CARD_OPEN_CONFIRM_ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, CARD_OPEN_CONFIRM_DELAY_MS));
      }
    }
    const error = new Error('אוצריא לא אישרה את מצב הפתיחה בזמן. לא נשלחו בקשות נוספות כדי למנוע ערבוב כרטיסיות.');
    error.code = 'CARD_OPEN_UNCONFIRMED';
    throw error;
  }

  async function sendCardReaderRequest(method, payload) {
    const result = unwrapHostResponse(await window.Otzaria.call(method, payload));
    if (result !== true) {
      const error = new Error('אוצריא לא אישרה את הבקשה לפתיחת הספר.');
      error.code = 'CARD_OPEN_REJECTED';
      throw error;
    }
  }

  async function activateCardLocation(plan, state = null) {
    const { book, index } = plan.entry;
    const actualIndex = plan.action === 'skip' && plan.current ? plan.current.index : index;
    state ||= await readCardReaderState();
    const active = cardActiveSlot(state, book, actualIndex);
    if (active !== null && plan.action !== 'reopen') return { state, slot: active, index: actualIndex };
    const candidates = state.tabs.filter((tab) => cardLocationMatches(book, actualIndex, tab.book));
    if (plan.action === 'skip' && candidates.length === 1) {
      await sendCardReaderRequest('reader.activateTab', { index: candidates[0].slot });
    } else {
      if (plan.action === 'skip' && candidates.length > 1) throw new Error('לא ניתן לזהות באופן חד-משמעי את הכרטיסייה המתאימה.');
      // An already-open pane can be unreported inside a combined tab. The
      // ordinary open API may focus it; never navigate it to a made-up index.
      await sendCardReaderRequest('reader.openBook', cardBookOpenPayload(book, actualIndex, plan.action === 'move'));
    }
    const confirmation = await waitForCardReader((next) => cardActiveSlot(next, book, actualIndex));
    return { state: confirmation.state, slot: confirmation.result, index: actualIndex };
  }

  async function openCardSideCompanion(base, side) {
    const baseActive = await activateCardLocation(base);
    const before = await readCardReaderState();
    if (cardActiveSlot(before, base.entry.book, baseActive.index) !== baseActive.slot) {
      throw new Error('הכרטיסייה הפעילה השתנתה לפני הפיצול. הפתיחה נעצרה.');
    }
    const index = side.action === 'skip' && side.current ? side.current.index : side.entry.index;
    const payload = cardBookOpenPayload(side.entry.book, index, false);
    payload.openInSidePane = true;
    await sendCardReaderRequest('reader.openBook', payload);
    const confirmation = await waitForCardReader((next) => cardActiveSlot(next, side.entry.book, index));
    const slot = confirmation.result;
    // The host replaces a single top-level tab with a CombinedTab, keeping
    // the same slot/count and reporting the newly active side pane. If the
    // base was already split, it can fall back to an ordinary tab instead.
    const paired = slot === baseActive.slot && confirmation.state.tabs.length === before.tabs.length;
    return { paired, slot, baseIndex: baseActive.index, sideIndex: index };
  }

  function cardOpeningUnits(plans, rules, books) {
    const first = new Map();
    for (const plan of plans) if (!first.has(plan.entry.bookIndex)) first.set(plan.entry.bookIndex, plan);
    const pairs = new Map();
    const companions = new Set();
    for (const rule of rules) {
      if (rule.mode !== 'side') continue;
      const [baseIndex, sideIndex] = rule.bookIndexes;
      const base = first.get(baseIndex), side = first.get(sideIndex);
      if (base && side) { pairs.set(base, side); companions.add(side); }
    }
    // Only the first position of each paired book belongs to the pair.
    // Additional positions are ordinary tabs, not extra side panes.
    return plans.filter((plan) => !companions.has(plan)).map((plan) => ({
      base: plan, side: pairs.get(plan) || null
    }));
  }

  function cardLastReadIndex(book, history) {
    for (const raw of history) {
      const candidate = cardReaderBook(raw);
      if (candidate && sameCardBook(book, candidate)) return candidate.index;
    }
    return null;
  }

  async function openCard(card, button) {
    if (!card?.books?.length) {
      cardsStatus.textContent = `בכרטיס „${card?.name || ''}” עדיין אין ספרים.`;
      return;
    }
    const openId = String(card.id || card.name || 'card');
    // Every card shares the same active reader target, even across card IDs.
    if (activeCardOpenIds.size || openingBookId !== null) {
      cardsStatus.textContent = 'מתבצעת פתיחת ספרים אחרת. יש להמתין לסיומה.';
      return;
    }
    activeCardOpenIds.add(openId);
    if (button) {
      button.disabled = true;
      button.setAttribute?.('aria-busy', 'true');
    }
    cardsStatus.textContent = `פותח את „${card.name}”…`;
    let completed = 0;
    const layoutFailures = [];
    const missingHistory = [];
    const start = Date.now();
    let openingStarted;
    try {
      // Opening is read-only with respect to saved cards. Canonical identities
      // are a per-job snapshot; explicit Repair is the only migration action.
      const generation = runtimeGeneration;
      const currentJob = () => generation === runtimeGeneration && runtimeBackgroundActive();
      const books = await resolveCardBooksCanonical(cloneData(card.books), {isCurrent:currentJob, parallel:true});
      if (!currentJob()) return;
      const resolvedAt = Date.now();
      window.HomeDiagnostics?.sample('card.resolve', resolvedAt - start);
      const rules = sanitizeCardLayoutRules(card.layoutRules, books.length);
      const problem = cardLayoutProblem(rules, books);
      if (problem) throw new Error(problem);
      const entries = books.flatMap((book, bookIndex) => book.positionMode === 'last'
        ? [{ book, bookIndex, index: null, last: true }]
        : [...new Set((book.positions?.length ? book.positions : [{ index: book.index }])
            .map((position) => cardPositionIndex(book, position.index)))]
          .map((index) => ({ book, bookIndex, index, last: false })));
      const initial = await readCardReaderState();
      const openBooks = initial.tabs.map((tab) => tab.book).filter(Boolean);
      const active = initial.current;
      if (active) {
        const i = openBooks.findIndex((book) => cardLocationMatches(active, active.index, book));
        if (i > 0) openBooks.unshift(...openBooks.splice(i, 1));
      }
      const matches = matchOpenBooksToEntries(entries, openBooks);
      let history = [];
      if (entries.some((entry) => entry.last && !matches.has(entry))) {
        try {
          const data = unwrapHostResponse(await window.Otzaria.call('history.list', { limit: CARD_OPEN_HISTORY_LIMIT }));
          if (Array.isArray(data)) history = data;
        } catch (error) { logCardEvent('warn', 'history.unavailable', hostErrorDetails(error)); }
      }
      for (const entry of entries) {
        if (!entry.last) continue;
        const current = matches.get(entry);
        const last = current?.index ?? cardLastReadIndex(entry.book, history);
        if (last === null || last === undefined) missingHistory.push(entry.book.title);
        entry.index = cardPositionIndex(entry.book, last);
      }
      const conflicts = entries.flatMap((entry) => {
        const current = matches.get(entry);
        return current && !entry.last && current.index !== entry.index
          ? [{ entry, current, currentIndex: current.index, targetIndex: entry.index }] : [];
      });
      let decisions = null;
      if (conflicts.length && card.conflictDefault === 'ask') {
        decisions = await askCardConflicts(conflicts);
        if (!decisions) {
          cardsStatus.textContent = `פתיחת הכרטיס „${card.name}” בוטלה.`;
          return;
        }
      }
      const conflicting = new Set(conflicts.map((item) => item.entry));
      const plans = entries.map((entry) => {
        const current = matches.get(entry);
        const action = !current ? 'open' : !conflicting.has(entry) ? 'skip'
          : card.conflictDefault === 'ask' ? decisions.get(entry) || 'skip'
          : ['skip', 'move', 'reopen'].includes(card.conflictDefault) ? card.conflictDefault : 'skip';
        return { entry, current, action };
      });
      const units = cardOpeningUnits(plans, rules, books);
      pendingCardOpenResume = { cardId: openId, cardName: card.name, startedAt: Date.now() };
      logCardEvent('info', 'start', { cardId: openId, entryCount: entries.length, unitCount: units.length });
      openingStarted = Date.now();
      window.HomeDiagnostics?.sample('card.prepare', openingStarted - resolvedAt);
      const receipts = [];
      for (const unit of units) {
        if (unit.side) {
          const result = await openCardSideCompanion(unit.base, unit.side);
          if (!result.paired) layoutFailures.push(`${unit.base.entry.book.title} / ${unit.side.entry.book.title}`);
          receipts.push({ unit, ...result });
          completed += 2;
        } else {
          const result = await activateCardLocation(unit.base);
          receipts.push({ unit, slot: result.slot, baseIndex: result.index });
          completed += 1;
        }
      }
      // Recheck representative tabs, not the intentionally hidden side pane.
      // A confirmed pair was observed atomically at its base slot and count;
      // asking the host to open the side again would create duplicates.
      const finalState = await readCardReaderState();
      const missing = receipts.filter(({ unit, baseIndex, sideIndex }) =>
        !finalState.tabs.some((tab) => cardLocationMatches(unit.base.entry.book, baseIndex, tab.book) ||
          (unit.side && cardLocationMatches(unit.side.entry.book, sideIndex, tab.book))));
      const primary = receipts[0];
      if (primary) {
        const { unit, baseIndex, sideIndex } = primary;
        const candidates = finalState.tabs.filter((tab) =>
          cardLocationMatches(unit.base.entry.book, baseIndex, tab.book) ||
          (primary.paired && unit.side && cardLocationMatches(unit.side.entry.book, sideIndex, tab.book)));
        // Prefer the original slot if it still matches; otherwise require a
        // unique match. Activate the top-level tab without moving either pane.
        const target = candidates.find((tab) => tab.slot === primary.slot) || (candidates.length === 1 ? candidates[0] : null);
        if (!target) throw new Error('לא ניתן לאתר בוודאות את הכרטיסייה הראשונה.');
        const activeSlot = cardActiveSlot(finalState, target.book, target.book.index);
        if (activeSlot !== target.slot) {
          await sendCardReaderRequest('reader.activateTab', { index: target.slot });
          await waitForCardReader((state) => {
            const baseSlot = cardActiveSlot(state, unit.base.entry.book, baseIndex);
            if (baseSlot === target.slot) return true;
            return Boolean(primary.paired && unit.side && cardActiveSlot(state, unit.side.entry.book, sideIndex) === target.slot);
          });
        }
      }
      const notices = [];
      if (layoutFailures.length) notices.push(`לא ניתן היה לפתוח יחד: ${layoutFailures.join(', ')}. הספרים נפתחו בנפרד.`);
      if (missing.length) notices.push(`לא אומתו ${missing.length} כרטיסיות בסיום הפתיחה.`);
      if (missingHistory.length) notices.push(`לא נמצא מיקום אחרון עבור: ${missingHistory.join(', ')}. נפתח בתחילת הספר.`);
      cardsStatus.textContent = (layoutFailures.length || missing.length
        ? `הכרטיס „${card.name}” נפתח חלקית.` : `הכרטיס „${card.name}” נפתח.`) + (notices.length ? ' ' + notices.join(' ') : '');
      logCardEvent(layoutFailures.length || missing.length ? 'warn' : 'info', 'complete', { cardId: openId, completed, layoutFailures, missing: missing.length, missingHistory });
      if (!layoutFailures.length && !missing.length && completed > 0) await closeHomeAfterNavigation();
    } catch (error) {
      const details = hostErrorDetails(error);
      cardsStatus.textContent = `פתיחת הכרטיס „${card.name}” ${completed ? 'הושלמה חלקית' : 'נכשלה'} (${completed} מיקומים אומתו). ${error?.message || details.code}`;
      logCardEvent('error', 'fatal', { cardId: openId, completed, ...details });
    } finally {
      pendingCardOpenResume = null;
      if (openingStarted != null) window.HomeDiagnostics?.sample('card.open', Date.now() - openingStarted);
      activeCardOpenIds.delete(openId);
      if (button) {
        button.disabled = false;
        button.removeAttribute?.('aria-busy');
      }
    }
  }

  async function openSelectedBooks(card) {
    if (!card.books.length) {
      cardsStatus.textContent = `בכרטיס „${card.name}” עדיין אין ספרים.`;
      return;
    }
    const dialog = document.createElement('dialog');
    const form = document.createElement('form');
    const title = document.createElement('h2');
    const list = document.createElement('div');
    const actions = document.createElement('div');
    const cancel = document.createElement('button');
    const open = document.createElement('button');
    dialog.className = 'card-selection-dialog';
    form.method = 'dialog';
    title.textContent = `פתיחת ספרים מתוך „${card.name}”`;
    list.className = 'selection-list';
    card.books.forEach((book, index) => {
      const label = document.createElement('label');
      const checkbox = document.createElement('input');
      const text = document.createElement('span');
      label.className = 'selection-item';
      checkbox.type = 'checkbox';
      checkbox.checked = true;
      checkbox.dataset.index = String(index);
      text.textContent = book.title;
      label.append(checkbox, text);
      list.append(label);
    });
    actions.className = 'dialog-actions';
    cancel.type = 'button';
    cancel.className = 'secondary-button';
    cancel.textContent = 'ביטול';
    open.type = 'submit';
    open.className = 'primary-button';
    open.textContent = 'פתח נבחרים';
    actions.append(cancel, open);
    form.append(title, list, actions);
    dialog.append(form);
    document.body.append(dialog);
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const indexes = Array.from(list.querySelectorAll('input:checked'))
        .map((checkbox) => Number(checkbox.dataset.index));
      dialog.close();
      const selected = selectCardBooks(card, indexes);
      if (!selected.books.length) return;
      await openCard(selected, null);
    });
    dialog.showModal();
  }

  async function updateCardPositions(card) {
    let previous = null;
    try {
      const openBooks = await getOpenBooks();
      previous = cloneData(cards);
      let updated = 0;
      card.books = card.books.map((book) => {
        if (book.positionMode === 'last') return book;
        const positions = (book.positions || [{ index: book.index }]).map((position) => ({ book, index: position.index, position }));
        const matches = matchOpenBooksToEntries(positions, openBooks);
        if (!matches.size) return book;
        const next = positions.map((entry) => {
          const current = matches.get(entry);
          if (!current || current.index === entry.index) return entry.position;
          updated += 1;
          return { index: current.index, ...(current.ref ? { ref: current.ref } : {}) };
        });
        return { ...book, index: next[0].index, positions: next };
      });
      if (!updated) { cardsStatus.textContent = 'לא נמצאו מיקומים חדשים לעדכון; מצב מיקום אחרון נשמר.'; return; }
      card.updatedAt = new Date().toISOString();
      await saveCards();
      cardsStatus.textContent = updated
        ? `עודכנו ${updated} מיקומים בכרטיס „${card.name}”.`
        : 'לא נמצאו ספרים תואמים בין הספרים הפתוחים.';
    } catch (error) {
      if (previous && error?.rollbackAllowed !== false) cards = previous;
      renderCards();
      cardsStatus.textContent = 'עדכון המיקומים נכשל.';
      console.error('[home-page] Card position update failed', error);
    }
  }

  function reviewCardIdentities(card, proposed) {
    const dialog = document.createElement('dialog');
    dialog.className = 'card-selection-dialog identity-review';
    dialog.setAttribute('aria-label', t('בדיקת מהדורות'));
    const heading = document.createElement('h2');
    heading.textContent = t('בדיקת מהדורות') + ' · ' + card.name;
    const list = document.createElement('div');
    list.className = 'selection-list';
    const actions = document.createElement('div');
    actions.className = 'dialog-actions';
    const cancel = document.createElement('button');
    cancel.className = 'secondary-button';
    cancel.textContent = t('ביטול');
    const save = document.createElement('button');
    save.className = 'primary-button';
    save.textContent = t('שמור שינויים מאומתים');
    const refresh = () => {
      save.disabled = !proposed.some((book, i) => book && JSON.stringify(book) !== JSON.stringify(card.books[i]));
    };
    card.books.forEach((book, i) => {
      const row = document.createElement('div');
      const label = document.createElement('span');
      label.setAttribute('data-i18n-skip', '');
      label.textContent = book.title + ' · ' + (book.bookUid || book.source || book.type);
      const status = document.createElement('small');
      status.textContent = proposed[i] ? (JSON.stringify(proposed[i]) === JSON.stringify(book)
        ? t('זהות מאומתת') : t('נמצא עדכון תואם')) : t('לא אומת. ללא בחירה הספר יישאר כפי שהוא.');
      row.append(label, status);
      if (!proposed[i] && !book.external) {
        const lookup = document.createElement('button');
        lookup.className = 'secondary-button';
        lookup.textContent = t('בחירת מהדורה');
        lookup.onclick = async () => {
          lookup.disabled = true;
          try {
            const data = unwrapHostResponse(await window.Otzaria.call('library.findBooks', {query:book.title, limit:10}));
            if (!dialog.open) return;
            const candidates = normalizeBooks(data).filter(b => b.type === book.type && b.bookUid && b.title === book.title);
            if (!candidates.length) { status.textContent = t('לא נמצאה מהדורה מתאימה'); return; }
            const select = document.createElement('select');
            select.setAttribute('aria-label', t('בחירת מהדורה') + ' · ' + book.title);
            select.setAttribute('data-i18n-skip','');
            select.add(new Option(t('השאר ללא שינוי'), ''));
            candidates.forEach((b, n) => select.add(new Option(
              [b.title, b.source, b.categoryPath, b.bookUid].filter(Boolean).join(' · '), String(n))));
            select.onchange = () => {
              const choice = candidates[select.value];
              proposed[i] = choice ? mergeCanonicalBookIdentity({
                ...book, id:undefined, source:undefined, path:undefined, bookId:choice.bookId || choice.title
              }, choice) : null;
              status.textContent = choice ? t('המהדורה תוחל בשמירה. המיקומים יישמרו.') : t('השאר ללא שינוי');
              refresh();
            };
            lookup.replaceWith(select);
            select.focus();
          } catch { status.textContent = t('טעינת המהדורות נכשלה'); }
          finally { lookup.disabled = false; }
        };
        row.append(lookup);
      }
      list.append(row);
    });
    refresh();
    actions.append(cancel, save);
    dialog.append(heading, list, actions);
    document.body.append(dialog);
    return new Promise(resolve => {
      cancel.onclick = () => dialog.close();
      save.onclick = () => dialog.close('save');
      dialog.addEventListener('close', () => {
        dialog.remove();
        resolve(dialog.returnValue === 'save');
      }, {once:true});
      dialog.showModal();
      cancel.focus();
    });
  }

  async function repairCardBooks(card) {
    let previous = null;
    try {
      const snapshot = JSON.stringify(card);
      const generation = runtimeGeneration;
      const current = () => generation === runtimeGeneration && runtimeBackgroundActive() && cards.includes(card);
      const proposed = await resolveCardBooksCanonical(card.books, { isCurrent:current, review:true });
      if (!current() || snapshot !== JSON.stringify(card)) return;
      if (!await reviewCardIdentities(card, proposed)) return;
      if (!current() || snapshot !== JSON.stringify(card)) {
        cardsStatus.textContent = t('הכרטיס השתנה. יש לבדוק את המהדורות מחדש.');
        return;
      }
      const resolved = proposed.map((book,i) => book || card.books[i]);
      const problem = cardLayoutProblem(card.layoutRules || [], resolved);
      if (problem) { cardsStatus.textContent = problem; return; }
      let changed = 0;
      resolved.forEach((book, index) => {
        if (JSON.stringify(book) !== JSON.stringify(card.books[index])) changed += 1;
      });
      if (!changed) {
        cardsStatus.textContent = 'כל מזהי הספרים כבר מעודכנים.';
        return;
      }
      previous = cloneData(cards);
      card.books = resolved;
      card.updatedAt = new Date().toISOString();
      await saveCards();
      renderCards();
      cardsStatus.textContent = `עודכנו בבטחה ${changed} זהויות ספרים בכרטיס „${card.name}”.`;
      logCardEvent('info', 'repair.saved', { cardId: card.id, changed });
    } catch (error) {
      if (previous && error?.rollbackAllowed !== false) cards = previous;
      renderCards();
      const details = hostErrorDetails(error);
      cardsStatus.textContent = `תיקון זהויות הספרים נכשל (${details.code}); הנתונים המקוריים נשמרו.`;
      logCardEvent('error', 'repair.failed', details);
    }
  }

  async function copyCardBookList(card) {
    const text = card.books.flatMap((book) => {
      if (book.positionMode !== 'fixed') return [`${book.title} — ללא שינוי אם הספר כבר פתוח`];
      return book.positions.map((position) => `${book.title} — ${positionUnit(book.type)} ${position.index || 0}`);
    }).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      cardsStatus.textContent = `רשימת הספרים של „${card.name}” הועתקה.`;
    } catch (error) {
      cardsStatus.textContent = 'לא ניתן להעתיק ללוח.';
      console.error('[home-page] Card list copy failed', error);
    }
  }

  async function confirmCardDeletion(card) {
    if (!card) return false;
    const title = t('העברה לסל המחזור');
    const content = t('להעביר את הכרטיס לסל המחזור?') + ' ' + card.name;
    const subtitle = t('אפשר לשחזר דרך הפלוס של הכרטיסים שלי.');

    // Prefer Otzaria's native warning dialog. Keep the in-plugin dialog as a
    // defensive fallback if ui.feedback was revoked or the host rejects it.
    if (!grantedPermissions.size || grantedPermissions.has('ui.feedback')) {
      try {
        const response = await window.Otzaria.call('ui.showWarning', { title, content, subtitle });
        const data = unwrapHostResponse(response);
        return data?.confirmed === true;
      } catch (error) {
        console.warn('[home-page] Native delete warning unavailable; using plugin fallback', error);
      }
    }

    return new Promise((resolve) => {
      if (!deleteCardConfirmDialog) { resolve(false); return; }
      const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      deleteCardConfirmMessage.textContent = content;
      let settled = false;
      const finish = (accepted) => {
        if (settled) return;
        settled = true;
        deleteCardConfirmCancel.removeEventListener('click', cancel);
        deleteCardConfirmAccept.removeEventListener('click', accept);
        deleteCardConfirmDialog.removeEventListener('cancel', onCancel);
        deleteCardConfirmDialog.removeEventListener('close', onClose);
        if (deleteCardConfirmDialog.open) deleteCardConfirmDialog.close();
        queueMicrotask(() => {
          if (!returnFocus?.isConnected) return;
          try { returnFocus.focus({ preventScroll: true }); } catch (_) { try { returnFocus.focus(); } catch (_) {} }
        });
        resolve(accepted);
      };
      const cancel = () => finish(false);
      const accept = () => finish(true);
      const onCancel = (event) => { event.preventDefault(); finish(false); };
      const onClose = () => finish(false);
      deleteCardConfirmCancel.addEventListener('click', cancel);
      deleteCardConfirmAccept.addEventListener('click', accept);
      deleteCardConfirmDialog.addEventListener('cancel', onCancel);
      deleteCardConfirmDialog.addEventListener('close', onClose);
      deleteCardConfirmDialog.showModal();
      queueMicrotask(() => {
        try { deleteCardConfirmCancel.focus({ preventScroll: true }); }
        catch (_) { deleteCardConfirmCancel.focus(); }
      });
    });
  }

  const cardManager = document.getElementById('card-manager');
  const managerList = document.getElementById('card-manager-list');
  const managerMessage = document.getElementById('card-manager-message');
  const managerAccept = document.getElementById('card-manager-accept');
  const managerExtra = document.getElementById('card-manager-extra');
  const managerCancel = document.getElementById('card-manager-cancel');
  const undoCard = document.getElementById('undo-card');
  let undoCardTimer;
  let undoCardId;

  function closeCardManager() {
    if (cardManager.open) cardManager.close();
    addCardButton.focus();
  }

  function showCardManager(title, accept, extra, onAccept, onExtra) {
    managerList.replaceChildren();
    document.getElementById('card-manager-title').textContent = t(title);
    managerMessage.textContent = '';
    managerAccept.textContent = t(accept);
    managerExtra.textContent = t(extra);
    managerExtra.classList.toggle('hidden', !extra);
    managerExtra.classList.toggle('danger', extra === 'ריקון סל המחזור');
    managerCancel.onclick = closeCardManager;
    const run = async (action) => {
      if (cardManager.hasAttribute('aria-busy')) return;
      cardManager.setAttribute('aria-busy', 'true');
      for (const button of [managerAccept, managerExtra, managerCancel]) button.disabled = true;
      try { await action(); }
      catch (error) {
        if (error.code === 'CARD_SAVE_STALE_INSTANCE') {
          await (cardsLoadPromise = loadCards());
          closeCardManager();
          cardsStatus.textContent = t('הכרטיסים השתנו. הרשימה רועננה, יש לבדוק שוב.');
        } else {
          managerMessage.textContent = t('הפעולה נכשלה. יש לבדוק את הקובץ ואת הרשאות השמירה ולנסות שוב.');
        }
      } finally {
        cardManager.removeAttribute('aria-busy');
        for (const button of [managerAccept, managerExtra, managerCancel]) button.disabled = false;
      }
    };
    managerAccept.onclick = () => run(onAccept);
    managerExtra.onclick = () => run(onExtra);
    if (!cardManager.open) cardManager.showModal();
    managerCancel.focus();
  }

  cardManager.addEventListener('cancel', event => {
    event.preventDefault();
    if (!cardManager.hasAttribute('aria-busy')) closeCardManager();
  });

  function cardDetail(card) {
    return [card.name, t('ספרים') + ' ' + card.books.length, card.books[0]?.title].filter(Boolean).join(' · ');
  }

  function copyCard(card) {
    return { ...card, id: makeCardId(), name: card.name.slice(0, 68) + ' (' + t('עותק') + ')' };
  }

  async function restoreRemovedCard(id, asCopy = false) {
    const entry = cardTrash.find(item => item.id === id);
    if (!entry) throw staleCardsError();
    if (!asCopy && cards.some(card => card.id === entry.card.id)) {
      showCardManager('כרטיס עם מזהה זה כבר קיים', 'שחזר כעותק', '',
        () => restoreRemovedCard(id, true));
      managerList.textContent = cardDetail(entry.card);
      return;
    }
    const active = [...cards];
    active.splice(Math.min(entry.index, active.length), 0, asCopy ? copyCard(entry.card) : entry.card);
    await saveCards({ cards: active, trash: cardTrash.filter(item => item.id !== id) });
    cardsStatus.textContent = t(entry.card.hiddenFromHome ? 'הכרטיס שוחזר ככרטיס מוסתר.' : 'הכרטיס שוחזר.');
    if (cardManager.open && cardTrash.length) showCardTrash();
    else closeCardManager();
  }

  function showCardTrash() {
    if (!cardTrash.length) { closeCardManager(); return; }
    const snapshot = JSON.stringify(cardTrash);
    const unchanged = () => { if (snapshot !== JSON.stringify(cardTrash)) throw staleCardsError(); };
    showCardManager('סל המחזור', 'שחזור', 'ריקון סל המחזור', () => {
      unchanged();
      return restoreRemovedCard(managerList.querySelector('input:checked').value);
    }, () => {
      unchanged();
      showCardManager('ריקון סל המחזור', 'מחיקה לצמיתות', '', async () => {
        unchanged();
        await saveCards({ cards, trash: [] });
        closeCardManager();
      });
      managerMessage.textContent = t('מספר הכרטיסים שיימחקו לצמיתות') + ' ' + cardTrash.length;
      managerCancel.onclick = showCardTrash;
    });
    cardTrash.forEach((entry, index) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'recycle';
      input.value = entry.id;
      input.checked = index === 0;
      label.dataset.i18nSkip = 'true';
      const date = new Date(entry.deletedAt).toLocaleString(window.HomeI18n?.language || 'he');
      label.append(input, cardDetail(entry.card) + ' · ' + date);
      managerList.append(label);
    });
    managerList.querySelector('input').focus();
  }

  document.getElementById('undo-card-delete').addEventListener('click', async () => {
    try { await restoreRemovedCard(undoCardId); }
    catch { await (cardsLoadPromise = loadCards()); cardsStatus.textContent = t('השחזור נכשל. יש לבדוק את סל המחזור.'); }
  });

  async function deleteCard(card, { confirmed = false } = {}) {
    if (!confirmed && !(await confirmCardDeletion(card))) return;
    const index = cards.findIndex(item => item.id === card.id);
    try {
      if (index < 0 || JSON.stringify(cards[index]) !== JSON.stringify(card)) throw staleCardsError();
      const entry = { id: makeCardId(), deletedAt: new Date().toISOString(), index, card: cards[index] };
      await saveCards({ cards: cards.filter(item => item.id !== card.id), trash: [entry, ...cardTrash] });
      if (cardEditor.open && editingCardId === card.id) closeCardEditor();
      clearTimeout(undoCardTimer);
      undoCardId = entry.id;
      undoCard.querySelector('span').textContent = card.name + ' · ' + t('הועבר לסל המחזור');
      undoCard.classList.remove('hidden');
      undoCardTimer = setTimeout(() => undoCard.classList.add('hidden'), 10000);
    } catch (error) {
      if (error.code === 'CARD_SAVE_STALE_INSTANCE') {
        if (!cardsDataQuarantined) showCardReadWarning('stale');
        if (cardEditor.open) document.getElementById('card-conflict').classList.remove('hidden');
      }
      setCardStatus('העברה לסל המחזור נכשלה.', true);
    }
  }

  // Tokens are scoped to a file explicitly chosen by the user. They never
  // enter the archive. Use Save As even when re-exporting an imported file.
  async function exportCardBackup() {
    const revision = cardsSaveRevision;
    const previous = cardBaseline;
    const latest = await readCardCopies();
    if (!previous || latest.problem || previous.problem || cardsDataQuarantined || activeCardsSave || pendingCardsSave ||
        revision !== cardsSaveRevision ||
        (latest.localKey !== previous.localKey && !latest.localMatchesSdk)) {
      managerMessage.textContent = t('לא ניתן לאמת את הכרטיסים העדכניים. לא נוצר גיבוי. יש לרענן ולנסות שוב.');
      return;
    }
    const snapshot = latest.state;
    applyCardCopies(latest);
    showBackupCounts(snapshot.cards, snapshot.trash);
    const blob = new Blob([JSON.stringify({ format: 'book-home', version: 1, schemaVersion: CARDS_SCHEMA_VERSION,
      cards: snapshot.cards, trash: snapshot.trash })], { type: 'application/json' });
    if (blob.size > 10 * 1024 * 1024) throw Error('Archive exceeds the SDK text-file limit');
    const upload = unwrapHostResponse(await window.Otzaria.call('fs.beginBinaryWrite',
      { purpose: 'user-file', expectedSize: blob.size }));
    try {
      const url = new URL(upload.uploadUrl);
      if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.protocol !== 'http:') throw Error();
      const result = await fetch(url, { method: 'PUT', body: blob, redirect: 'error', credentials: 'omit' });
      if (!result.ok) throw Error();
      const saved = unwrapHostResponse(await window.Otzaria.call('fs.commitUserFileWrite', {
        writeToken: upload.writeToken, suggestedName: 'book-home-' + new Date().toISOString().slice(0, 10),
        extension: 'json', title: t('ייצוא כרטיסים')
      }));
      if (!saved.cancelled) closeCardManager();
    } catch (error) {
      await window.Otzaria.call('fs.abortBinaryWrite', { writeToken: upload.writeToken }).catch(() => {});
      throw error;
    }
  }

  function combineCardCopies(base, state, identical) {
    const next = cloneData(base);
    const changes = [];
    let conflicts = 0;
    for (const group of ['cards', 'trash']) {
      const byId = new Map(next[group].map(item => [item.id, item]));
      for (const item of state[group]) {
        const old = byId.get(item.id);
        if (old && identical(old, item)) continue;
        const conflict = !!old || (group === 'cards' && base.trash.some(entry => entry.card.id === item.id));
        const card = group === 'cards' ? item : item.card;
        if (conflict) conflicts++;
        next[group].push(!conflict ? item : group === 'cards' ? copyCard(item) : { ...item, id: makeCardId() });
        changes.push([t(group === 'cards' ? 'כרטיסים פעילים' : 'סל המחזור'), cardDetail(card),
          conflict ? t('עותק') : ''].filter(Boolean).join(' · '));
      }
    }
    return { next, changes, conflicts };
  }

  function listCardChanges(changes) {
    for (const change of changes) {
      const row = document.createElement('p');
      row.dataset.i18nSkip = 'true';
      row.textContent = change;
      managerList.append(row);
    }
  }

  function reviewCardCopies(recovery) {
    const { next, changes } = combineCardCopies(recovery.sdk, recovery.local, sameCardContent);
    showCardManager('בדיקת עותקי הכרטיסים', 'אישור ושמירה', '', async () => {
      await saveCards(next, recovery);
      closeCardManager();
      cardsStatus.textContent = t('הכרטיסים נשמרו. אפשר לשמור ולייצא כרגיל.');
    });
    managerMessage.textContent = t('הכרטיסים וסל המחזור מאוצריא יישמרו בסדר הקיים. גרסאות מקומיות שונות של אותו כרטיס יתווספו כעותקים נפרדים.');
    listCardChanges([
      t('אוצריא') + ' · ' + t('כרטיסים פעילים') + ' ' + recovery.sdk.cards.length +
        ' · ' + t('סל המחזור') + ' ' + recovery.sdk.trash.length,
      t('גיבוי מקומי') + ' · ' + t('כרטיסים פעילים') + ' ' + recovery.local.cards.length +
        ' · ' + t('סל המחזור') + ' ' + recovery.local.trash.length,
      t('תוספות מהגיבוי המקומי') + ' ' + changes.length, ...changes
    ]);
  }

  function previewCardImport(source) {
    const archive = JSON.parse(source);
    if (archive.format !== 'book-home' || archive.version !== 1 || archive.schemaVersion !== CARDS_SCHEMA_VERSION ||
        !Array.isArray(archive.cards) || !Array.isArray(archive.trash)) throw Error();
    const { state } = readCardCopy(archive, 'sdk');
    if (!state) throw Error();
    const identical = (a, b) => cardStorageKey(a) === cardStorageKey(b);
    // Reject any lossy normalization. Only the canonical backup format is accepted.
    if (!identical(state.cards, archive.cards) || !identical(state.trash, archive.trash)) throw Error();
    const base = { cards, trash: cardTrash };
    const before = JSON.stringify(base);
    const { next, changes, conflicts } = combineCardCopies(base, state, identical);
    if (!changes.length) { managerMessage.textContent = t('אין כרטיסים חדשים לייבוא.'); return; }
    showCardManager('תצוגה מקדימה לפני ייבוא', 'ייבוא', '', async () => {
      if (before !== JSON.stringify({ cards, trash: cardTrash })) throw staleCardsError();
      await saveCards(next);
      closeCardManager();
      cardsStatus.textContent = t('ייבוא הכרטיסים הושלם.');
    });
    listCardChanges(changes);
    managerMessage.textContent = t('תוספות') + ' ' + changes.length + ' · ' + t('מתוכן התנגשויות שיישמרו כעותק') + ' ' + conflicts;
  }

  async function importCardBackup() {
    const file = unwrapHostResponse(await window.Otzaria.call('fs.pickUserFile',
      { extensions: ['json'], access: 'read', title: t('ייבוא כרטיסים') }));
    if (file.cancelled) return;
    if (file.size > 10 * 1024 * 1024) throw Error();
    const source = unwrapHostResponse(await window.Otzaria.call('fs.readTextFile', { token: file.token }));
    previewCardImport(source);
  }

  function showBackupCounts(active, removed) {
    managerMessage.textContent = t('כרטיסים פעילים') + ' ' + active.length + ' · ' + t('סל המחזור') + ' ' + removed.length;
  }

  function showCardBackup() {
    if (cardsDataQuarantined || !cardBaseline) {
      document.getElementById('retry-cards').focus();
      return;
    }
    showCardManager('גיבוי וייבוא כרטיסים', 'ייצוא כרטיסים', 'ייבוא כרטיסים', exportCardBackup, importCardBackup);
    showBackupCounts(cards, cardTrash);
    managerList.textContent = t('הגיבוי כולל כרטיסים מוסתרים, מיקומי קריאה ונתיבי ספרים. יש לשמור אותו במקום פרטי.');
  }

  async function searchBooksForCard(query) {
    const sequence = ++cardSearchSequence;
    const generation = editorBackgroundGeneration;
    const isCurrent = () => sequence === cardSearchSequence && editorWorkIsCurrent(generation) && cardEditor.open;
    const normalized = String(query || '').trim();

    if (normalized.length < MIN_QUERY_LENGTH) {
      hideCardSuggestions();
      return [];
    }

    if (!isCurrent()) return [];
    try {
      const data = await callHostWithRetry('library.findBooks', {
        query: normalized,
        limit: 10
      }, { isCurrent });
      if (!isCurrent()) return [];
      const found = await enrichVisibleBooks(normalizeBooks(data), isCurrent, ['type', 'categoryPath']);
      if (!isCurrent()) return [];

      cardSuggestionMatches = found
        .map((book) => sanitizeCardBook(book))
        .filter(Boolean);
      activeCardBookResultIndex = -1;
      setCardStatus(
        cardSuggestionMatches.length ? '' : 'לא נמצאו ספרים בשם זה.',
        !cardSuggestionMatches.length
      );
      renderCardSuggestions();
      return cardSuggestionMatches;
    } catch (error) {
      if (!isCurrent()) return [];
      hideCardSuggestions();
      setCardStatus('חיפוש הספרים נכשל.', true);
      console.error('[home-page] Card book search failed', error);
      return [];
    }
  }

  // Otzaria #7434 accepts the exact names from plugin.listInstalled, including
  // namespace prefixes. Use the host's rendered silhouette with the home tint.
  let resolvedToolIcons = new Map();
  let iconRequestSequence = 0;
  let toolIconsPending = false;

  async function decodeToolIcon(src) {
    if (typeof src !== 'string' || src.length > 128 * 1024 ||
        !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(src)) return false;
    const image = document.createElement('img');
    image.src = src;
    try {
      await image.decode();
      return image.naturalWidth > 0 && image.naturalHeight > 0;
    } catch { return false; }
  }

  async function resolveToolIcons(names, current) {
    const result = new Map();
    const unique = [...new Set(names.filter(name => typeof name === 'string' && name.length && name.length <= 128))];
    for (let i = 0; i < unique.length && current(); i += 64) {
      const batch = unique.slice(i, i + 64);
      let timeout;
      try {
        const resolveBatch = async () => {
          const data = unwrapHostResponse(await window.Otzaria.call('icons.resolve', { names: batch }));
          const icons = data?.icons;
          if (!current() || !icons || typeof icons !== 'object' || Array.isArray(icons)) return [];
          const color = /^#[a-f0-9]{6}$/i.test(data.color) ? data.color : '';
          return Promise.all(batch.map(async name => {
            const src = Object.hasOwn(icons, name) ? icons[name] : null;
            return await decodeToolIcon(src) ? [name, { src, color }] : null;
          }));
        };
        const decoded = await Promise.race([
          resolveBatch(),
          new Promise(resolve => { timeout = setTimeout(() => resolve(null), 5000); })
        ]);
        if (!decoded) { result.transient = true; break; }
        if (!current()) break;
        for (const item of decoded) if (item) result.set(...item);
      } catch (error) {
        // Older WebViews reject the method. Don't retry an unsupported API
        // for every batch, and retain any successful results from earlier ones.
        if (/not_supported|unknown_method|method_not_found/i.test(error?.code || error?.message)) break;
        if (error?.retryable || /timeout|rate_limited|unavailable/.test(error?.code)) result.transient = true;
      } finally {
        clearTimeout(timeout);
      }
    }
    return result;
  }

  function renderInstalledPluginToolIcon(container, installedPlugin) {
    const reported = String(installedPlugin?.toolTabIconName || '');
    const icon = resolvedToolIcons.get(reported);
    const glyph = document.createElement('span');
    glyph.setAttribute('aria-hidden', 'true');
    if (icon) {
      glyph.className = 'plugin-native-icon';
      glyph.style.setProperty('--plugin-icon-url', 'url("' + icon.src + '")');
    } else {
      const name = installedPlugin?.name || container.closest('.plugin-shortcut')?.dataset.pluginName || '';
      glyph.className = 'plugin-icon-initial';
      glyph.setAttribute('data-i18n-skip', '');
      glyph.textContent = Array.from(name.trim())[0] || '…';
    }
    container.replaceChildren(glyph);
    container.dataset.iconSource = icon ? 'otzaria' : 'initial';
    container.dataset.iconName = icon ? reported : '';
    container.dataset.reportedIconName = reported;
    updateHiddenPluginPreview(container);
  }

  let toolRetryTimer;
  async function syncPluginIconSources(retry = true) {
    clearTimeout(toolRetryTimer);
    const sequence = ++iconRequestSequence;
    const generation = runtimeGeneration;
    const current = () => sequence === iconRequestSequence && generation === runtimeGeneration && runtimeBackgroundActive();
    const nodes = [...pluginShortcuts.querySelectorAll('.plugin-shortcut-icon')];
    toolIconsPending = true;
    const icons = await resolveToolIcons(nodes.map(node => node.dataset.reportedIconName), current);
    if (!current()) return;
    toolIconsPending = false;
    if (retry && icons.transient) {
      toolRetryTimer = setTimeout(() => {
        if (current()) void syncPluginIconSources(false);
      }, 3500);
    }

    const previous = resolvedToolIcons;
    resolvedToolIcons = icons;
    // Both interfaces report the same primary. The theme event is authoritative
    // during theme changes, even if a previous PNG is still being decoded.
    const primary = icons.values().next().value?.color;
    if (primary && !lastHostTheme?.colorScheme?.primary) {
      document.documentElement.style.setProperty('--color-primary', primary);
    }
    for (const node of nodes) {
      if (!node.isConnected || node.dataset.iconSource === 'store') continue;
      const name = node.dataset.reportedIconName;
      const before = previous.get(name), after = icons.get(name);
      if (before?.src !== after?.src || before?.color !== after?.color) {
        renderInstalledPluginToolIcon(node, { toolTabIconName: name });
      }
    }

    // A single unknown name must not override the user's choice for all
    // plugins. An empty launcher also tells us nothing about SDK support.
    const wasStore = useStoreIcons();
    toolIconsUnavailable = nodes.length > 0 && icons.size === 0;
    syncHomeSettingsControls();
    if (wasStore !== useStoreIcons()) void refreshStoreConnectivity();
    else void syncStoreIcons();
  }

  let pluginSnackTimer = null;

  function showPluginSnack(message, kind = 'general') {
    let snack = document.getElementById('plugin-action-snack');
    if (!snack) {
      snack = document.createElement('div');
      snack.id = 'plugin-action-snack';
      snack.className = 'otzaria-snack';
      snack.setAttribute('role', 'status');
      snack.setAttribute('aria-live', 'polite');
      snack.setAttribute('aria-atomic', 'true');
      document.body.append(snack);
    }

    clearTimeout(pluginSnackTimer);
    snack.dataset.kind = kind;
    snack.textContent = String(message || '');
    snack.classList.add('visible');

    pluginSnackTimer = setTimeout(() => {
      snack.classList.remove('visible');
    }, 5200);
  }

  function pluginOpenFailureMessage(error, pluginName) {
    const message = String(error?.message || error || '').toLowerCase();

    if (
      message.includes('not installed') ||
      message.includes('error.not_found')
    ) {
      return `התוסף "${pluginName}" אינו מותקן עוד.`;
    }

    if (
      message.includes('disabled') ||
      message.includes('error.unavailable')
    ) {
      return `התוסף "${pluginName}" מושבת באוצריא.`;
    }

    return 'אפשרות זו עדיין אינה מתאימה לגרסת אוצריא המותקנת. בעז״ה בגרסה הבאה.';
  }

  async function openInstalledPlugin(installedPlugin, button) {
    const pluginName = String(installedPlugin?.name || '').trim() || 'התוסף';
    const pluginId = String(installedPlugin?.pluginId || '').trim();

    // listInstalled supplies the canonical pluginId; opening another plugin
    // is performed only through plugin.openOther.
    if (!pluginId) {
      showPluginSnack(
        'אפשרות זו עדיין אינה מתאימה לגרסת אוצריא המותקנת. בעז״ה בגרסה הבאה.'
      );
      return;
    }

    if (installedPlugin?.enabled === false) {
      showPluginSnack(`התוסף "${pluginName}" מושבת באוצריא.`);
      return;
    }

    const wasDisabled = button.disabled;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');

    try {
      // API חדש: פתיחת תוסף אחר דרך PluginPageLauncher.
      // ההרשאה הייעודית היא plugin.open_other.
      const response = await window.Otzaria.call('plugin.openOther', { pluginId });
      if (unwrapHostResponse(response) !== true) throw new Error('plugin.openOther returned false');
      await closeHomeAfterNavigation(pluginId);
    } catch (error) {
      // Surface the host/API failure directly; no alternate opening route is used.
      showPluginSnack(pluginOpenFailureMessage(error, pluginName));
      console.warn('[home-page] Could not open installed plugin via plugin.openOther', {
        pluginId,
        pluginName,
        error
      });
    } finally {
      button.disabled = wasDisabled;
      button.removeAttribute('aria-busy');
    }
  }


  function makeStudyLinksRequestId() {
    return `book-home-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function comparePluginVersions(left, right) {
    const normalize = (value) => String(value || '')
      .trim()
      .split(/[+-]/, 1)[0]
      .split('.')
      .map((part) => {
        const match = String(part).match(/^\d+/);
        return match ? Number(match[0]) : 0;
      });
    const a = normalize(left);
    const b = normalize(right);
    const length = Math.max(a.length, b.length, 3);
    for (let index = 0; index < length; index += 1) {
      const av = a[index] || 0;
      const bv = b[index] || 0;
      if (av !== bv) return av > bv ? 1 : -1;
    }
    return 0;
  }

  function studyLinksSupportsCardBridge(pluginInfo = studyLinksPluginInfo) {
    if (!pluginInfo || pluginInfo?.enabled === false) return false;
    return comparePluginVersions(pluginInfo.version, MIN_STUDY_LINKS_BRIDGE_VERSION) >= 0;
  }

  function showStudyLinksUpdateRequired() {
    studyLinksImportRequestId = null;
    cardsStatus.textContent = `גרסת שערי תורה נדרשת: ${MIN_STUDY_LINKS_BRIDGE_VERSION}`;
  }

  async function requestStudyLinksImport() {
    if (!studyLinksInstalled) return;

    // plugin.openOther פותח את תוסף היעד בפועל. לכן בודקים את הגרסה
    // לפני הקריאה, כדי שגרסה ישנה שאינה יודעת להחזיר כרטיסים לא תיפתח כלל.
    if (!studyLinksSupportsCardBridge()) {
      showStudyLinksUpdateRequired();
      return;
    }

    const requestId = makeStudyLinksRequestId();
    studyLinksImportRequestId = requestId;
    importStudyLinksButton.disabled = true;
    importStudyLinksButton.setAttribute('aria-busy', 'true');
    cardsStatus.textContent = 'מקבל כרטיסים משערי תורה…';
    try {
      await window.Otzaria.call('plugin.openOther', {
        pluginId: 'study-links',
        param: {
          action: 'book-home.request-card-export',
          protocol: 'otzaria-card-transfer',
          protocolVersion: 1,
          requestId,
          targetPluginId: 'book-home'
        }
      });
    } catch (error) {
      studyLinksImportRequestId = null;
      cardsStatus.textContent = 'לא ניתן לקבל את הכרטיסים משערי תורה.';
      console.warn('[home-page] Study Links import request failed', error);
    } finally {
      importStudyLinksButton.disabled = !studyLinksInstalled;
      importStudyLinksButton.removeAttribute('aria-busy');
    }
  }

  function normalizeImportedCardName(value) {
    return String(value || '')
      .normalize('NFKC')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleLowerCase('he');
  }

  function cardContainsAllBooks(existingCard, importedCard) {
    const existingBooks = Array.isArray(existingCard?.books) ? existingCard.books : [];
    const importedBooks = Array.isArray(importedCard?.books) ? importedCard.books : [];
    return importedBooks.every((importedBook) =>
      existingBooks.some((existingBook) => sameCardBook(existingBook, importedBook))
    );
  }

  function isRedundantStudyLinksCard(importedCard) {
    const importedName = normalizeImportedCardName(importedCard?.name);
    if (!importedName) return false;
    return cards.some((existingCard) =>
      normalizeImportedCardName(existingCard?.name) === importedName &&
      cardContainsAllBooks(existingCard, importedCard)
    );
  }

  function dedupeImportedBooksPreservePositions(rawBooks) {
    const output = [];
    for (const raw of Array.isArray(rawBooks) ? rawBooks : []) {
      const book = sanitizeCardBook(raw);
      if (!book) continue;
      const existing = output.find((candidate) => sameCardBook(candidate, book));
      if (!existing) {
        output.push(book);
        continue;
      }
      if (existing.positionMode === 'fixed' && book.positionMode === 'fixed') {
        const seen = new Set(existing.positions.map((position) => `${position.index}|${position.ref || ''}`));
        for (const position of book.positions) {
          const key = `${position.index}|${position.ref || ''}`;
          if (!seen.has(key) && existing.positions.length < CARD_MAX_POSITIONS_PER_BOOK) {
            existing.positions.push(position);
            seen.add(key);
          }
        }
        existing.index = existing.positions[0]?.index ?? existing.index;
      }
      // If either copy is 'last', retain that semantic rather than converting
      // it into an arbitrary fixed position.
      if (existing.positionMode === 'last' || book.positionMode === 'last') {
        existing.positionMode = 'last';
      }
    }
    return output;
  }

  function convertStudyLinksCard(rawCard) {
    if (!rawCard || typeof rawCard !== 'object') return null;
    const converted = sanitizeCard({
      ...rawCard,
      id: makeCardId(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      books: dedupeImportedBooksPreservePositions(rawCard.books)
    });
    if (!converted) return null;
    // layoutRules are a book-home-only feature. A Study Links card has no
    // equivalent rule, so importing must not invent a layout implicitly.
    converted.layoutRules = [];
    return converted;
  }

  function chooseStudyLinksCardsForImport(cardsToOffer) {
    const offered = Array.isArray(cardsToOffer) ? cardsToOffer : [];
    return new Promise((resolve) => {
      if (!studyLinksImportDialog || !studyLinksImportGrid || !offered.length) {
        resolve([]);
        return;
      }

      const returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      studyLinksImportGrid.replaceChildren();
      const single = offered.length === 1;

      studyLinksImportHelp.textContent = single
        ? `נמצא כרטיס אחד: „${offered[0].name}”. האם לייבא אותו לדף הבית?`
        : `נמצאו ${offered.length} כרטיסים. בחר אילו מהם לייבא לדף הבית.`;

      offered.forEach((card, index) => {
        const item = document.createElement('label');
        const name = document.createElement('span');

        item.className = 'hidden-card-choice';

        name.className = 'hidden-card-choice-name';
        name.setAttribute('data-i18n-skip', 'true');
        name.textContent = card.name;

        if (!single) {
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.className = 'hidden-card-choice-checkbox';
          checkbox.dataset.importIndex = String(index);
          checkbox.checked = true;
          checkbox.setAttribute('aria-label', `ייבא את הכרטיס ${card.name}`);
          checkbox.addEventListener('change', () => {
            studyLinksImportAccept.disabled =
              !studyLinksImportGrid.querySelector('input[type="checkbox"]:checked');
          });
          item.append(checkbox);
        } else {
          item.classList.add('study-links-single-card');
        }

        item.append(createCardIcon(card.name), name);
        studyLinksImportGrid.append(item);
      });

      studyLinksImportAccept.disabled = false;

      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        studyLinksImportCancel.removeEventListener('click', cancel);
        studyLinksImportAccept.removeEventListener('click', accept);
        studyLinksImportDialog.removeEventListener('cancel', onCancel);
        studyLinksImportDialog.removeEventListener('close', onClose);
        if (studyLinksImportDialog.open) studyLinksImportDialog.close();
        queueMicrotask(() => {
          if (!returnFocus?.isConnected) return;
          try { returnFocus.focus({ preventScroll: true }); } catch (_) { try { returnFocus.focus(); } catch (_) {} }
        });
        resolve(result);
      };
      const cancel = () => finish([]);
      const accept = () => {
        if (single) {
          finish([offered[0]]);
          return;
        }
        const indexes = [...studyLinksImportGrid.querySelectorAll('input[type="checkbox"]:checked')]
          .map((input) => Number(input.dataset.importIndex))
          .filter((index) => Number.isInteger(index) && index >= 0 && index < offered.length);
        finish(indexes.map((index) => offered[index]));
      };
      const onCancel = (event) => {
        event.preventDefault();
        finish([]);
      };
      const onClose = () => finish([]);

      studyLinksImportCancel.addEventListener('click', cancel);
      studyLinksImportAccept.addEventListener('click', accept);
      studyLinksImportDialog.addEventListener('cancel', onCancel);
      studyLinksImportDialog.addEventListener('close', onClose);

      studyLinksImportDialog.showModal();
      queueMicrotask(() => {
        const target = single
          ? studyLinksImportAccept
          : studyLinksImportGrid.querySelector('input[type="checkbox"]');
        if (!(target instanceof HTMLElement)) return;
        try { target.focus({ preventScroll: true }); } catch (_) { target.focus(); }
      });
    });
  }

  async function receiveStudyLinksTransfer(data) {
    const param = data?.param;
    if (String(data?.openedBy || '') !== 'study-links') return false;
    if (!param || param.protocol !== 'otzaria-card-transfer' || Number(param.protocolVersion) !== 1) return false;
    if (param.action !== 'book-home.card-export') return false;
    if (!studyLinksImportRequestId || String(param.requestId || '') !== studyLinksImportRequestId) return false;
    studyLinksImportRequestId = null;

    const incoming = Array.isArray(param.cards) ? param.cards : [];
    if (!incoming.length) {
      cardsStatus.textContent = 'שערי תורה לא החזיר כרטיסים לייבוא.';
      return true;
    }

    const converted = incoming.map(convertStudyLinksCard).filter(Boolean);
    const skippedInvalid = incoming.length - converted.length;
    const toImport = [];
    let skippedExisting = 0;

    for (const card of converted) {
      // If a card with the same name in book-home already contains every book
      // from the Study Links card, importing it would add no new book content.
      // This includes an exact duplicate and the case where book-home already
      // has the same card plus additional books.
      if (isRedundantStudyLinksCard(card) || toImport.some((queued) =>
        normalizeImportedCardName(queued.name) === normalizeImportedCardName(card.name) &&
        cardContainsAllBooks(queued, card)
      )) {
        skippedExisting += 1;
        continue;
      }
      toImport.push(card);
    }

    if (!toImport.length) {
      const details = [];
      if (skippedExisting) details.push(`${skippedExisting} כבר קיימים בדף הבית`);
      if (skippedInvalid) details.push(`${skippedInvalid} לא היו תקינים`);
      cardsStatus.textContent = details.length
        ? `לא יובאו כרטיסים: ${details.join(', ')}.`
        : 'לא נמצאו כרטיסים חדשים לייבוא.';
      return true;
    }

    const selectedToImport = await chooseStudyLinksCardsForImport(toImport);
    if (!selectedToImport.length) {
      cardsStatus.textContent = 'ייבוא הכרטיסים בוטל.';
      return true;
    }

    const previous = cloneData(cards);
    cards = [...cards, ...selectedToImport];
    try {
      await saveCards();
      renderCards();
      const details = [`יובאו ${selectedToImport.length} כרטיסים משערי תורה`];
      if (skippedExisting) details.push(`${skippedExisting} דולגו כי כבר קיימים או שדף הבית מכיל בהם יותר ספרים`);
      if (skippedInvalid) details.push(`${skippedInvalid} דולגו כלא תקינים`);
      cardsStatus.textContent = `${details.join('; ')}.`;
    } catch (error) {
      if (error?.rollbackAllowed !== false) cards = previous;
      renderCards();
      cardsStatus.textContent = 'ייבוא הכרטיסים משערי תורה נכשל ולא בוצעו שינויים.';
      console.warn('[home-page] Study Links card import failed', error);
    }
    return true;
  }

  function normalizePluginCatalogName(value) {
    return String(value || '')
      .normalize('NFKC')
      .replace(/[\u0591-\u05C7]/g, '')
      .replace(/[״“”„"'׳`´’‘]/g, '')
      .replace(/[‐‑‒–—−_-]+/g, ' ')
      .replace(/\+/g, ' plus ')
      .replace(/[()[\]{}:;,.!?/\\|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleLowerCase('he');
  }

  function catalogPluginIndexes(catalog) {
    const byName = new Map();
    const byNormalizedName = new Map();
    const byStableId = new Map();

    for (const plugin of Array.isArray(catalog) ? catalog : []) {
      const name = String(plugin?.name || '').trim();
      if (name && !byName.has(name)) byName.set(name, plugin);

      const normalizedName = normalizePluginCatalogName(name);
      if (normalizedName && !byNormalizedName.has(normalizedName)) {
        byNormalizedName.set(normalizedName, plugin);
      }

      // The public catalogue currently exposes a server-side id/slug, while
      // future versions may also expose the manifest/plugin id. Index every
      // explicitly named stable-id field, but never assume a server id equals
      // an Otzaria manifest id unless the values actually match.
      for (const candidate of [
        plugin?.pluginId,
        plugin?.manifestId,
        plugin?.packageId,
        plugin?.id,
        plugin?.slug
      ]) {
        const key = String(candidate || '').trim();
        if (key && !byStableId.has(key)) byStableId.set(key, plugin);
      }
    }

    return { byName, byNormalizedName, byStableId };
  }

  function findCatalogPlugin(installedPlugin, indexes) {
    const pluginId = String(installedPlugin?.pluginId || '').trim();
    if (pluginId) {
      const idMatch = indexes.byStableId.get(pluginId);
      if (idMatch) return idMatch;
    }

    const name = String(installedPlugin?.name || '').trim();
    if (name) {
      const exact = indexes.byName.get(name);
      if (exact) return exact;

      const normalized = normalizePluginCatalogName(name);
      if (normalized) {
        const normalizedMatch = indexes.byNormalizedName.get(normalized);
        if (normalizedMatch) return normalizedMatch;
      }
    }

    return null;
  }

  // A user preference or missing host icons selects Store images. Keep the
  // current thumbnail until its replacement loads, even for hidden shortcuts.
  const STORE_ORIGIN = 'https://otzaria.org';
  let hostOffline = false;
  let hostConnectivityKnown = false;
  let storeConnectivityPending = false;
  let connectivityGeneration = 0;
  let storeCatalog = null;
  let storeRequest = null;
  let storeRetryTimer = null;
  let storeSyncPending = false;
  let storeCatalogTime = 0;
  const storeThumbnails = new WeakMap();

  // Keep one small, verified PNG per plugin in Otzaria's private storage.
  // The host may isolate WebView origins or discard its temporary file URLs.
  const STORE_CACHE_PREFIX = 'home_page_store_thumbnail_v1:';
  const storeCacheChecked = new WeakSet();

  function storeCacheKey(node) {
    return STORE_CACHE_PREFIX + node.closest('.plugin-shortcut-wrap').dataset.pluginKey;
  }

  function storeCacheAllowed() {
    return useStoreIcons() && grantedPermissions.has('network.access');
  }

  function storeImageCurrent(previous, record, revision, now) {
    if (!previous) return false;
    // A missing catalog entry or a generic logo is not an image update.
    if (!record || (!String(record.image || '').trim() && previous.custom)) return true;
    const published = Date.parse(record.updatedAt);
    if (previous.custom && published && published < previous.published) return true;
    if (previous.revision !== revision) return false;
    // Without a public revision a URL can change its contents silently.
    // Recheck it once per launch, then use the normal hourly refresh.
    if (previous.restored && record.image && !record.updatedAt && !record.version) return false;
    return now >= previous.time && now - previous.time < 3600000;
  }

  function validStoreCacheEntry(entry) {
    if (!entry || typeof entry.revision !== 'string' || entry.revision.length > 4096 ||
        !Number.isSafeInteger(entry.time) || entry.time < 0 || typeof entry.custom !== 'boolean' ||
        !Number.isFinite(entry.published) || typeof entry.src !== 'string' || entry.src.length > 65536 ||
        !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(entry.src)) return false;
    // Check the PNG header before decoding, including the dimensions in IHDR.
    try {
      const base64 = entry.src.slice('data:image/png;base64,'.length);
      const bytes = Uint8Array.from(atob(base64.slice(0, 32)), char => char.charCodeAt(0));
      const header = new DataView(bytes.buffer);
      const width = header.getUint32(16), height = header.getUint32(20);
      return header.getUint32(12) === 0x49484452 && width > 0 && height > 0 && Math.max(width, height) === 96;
    } catch { return false; }
  }

  async function displayStoreThumbnail(node, entry, signal, restored = false) {
    if (signal.aborted || !node.isConnected || !storeCacheAllowed()) return false;
    const image = document.createElement('img');
    image.alt = '';
    image.src = entry.src;
    try { await image.decode(); } catch { return false; }
    if (signal.aborted || !node.isConnected || !storeCacheAllowed()) return false;
    if (restored) {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      if (!hasVisibleStorePixels(context.getImageData(0, 0, canvas.width, canvas.height).data)) return false;
    }
    storeThumbnails.set(node, { ...entry, restored });
    if (node.firstElementChild?.getAttribute('src') !== entry.src) {
      node.replaceChildren(image);
      node.dataset.iconSource = 'store';
      updateHiddenPluginPreview(node);
    }
    return true;
  }

  async function restoreStoreThumbnails(nodes, signal) {
    const pending = nodes.filter(node => node.dataset.iconSource !== 'store' && !storeCacheChecked.has(node));
    const worker = async () => {
      while (pending.length && !signal.aborted) {
        const node = pending.shift();
        if (!node.isConnected) continue;
        try {
          const entry = unwrapHostResponse(await window.Otzaria.call('storage.get', { key: storeCacheKey(node) }));
          if (validStoreCacheEntry(entry)) await displayStoreThumbnail(node, entry, signal, true);
          if (!signal.aborted) storeCacheChecked.add(node);
        } catch { /* Cache misses, damaged data and read failures allow a fresh download. */ }
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, pending.length) }, worker));
  }

  async function rememberStoreThumbnail(node, entry, signal) {
    if (!validStoreCacheEntry(entry) || signal.aborted || !node.isConnected) return;
    try {
      const key = storeCacheKey(node);
      // Another home tab may have refreshed this icon during our download.
      const saved = unwrapHostResponse(await window.Otzaria.call('storage.get', { key }));
      if (signal.aborted || !node.isConnected || !storeCacheAllowed()) return;
      if (validStoreCacheEntry(saved) && ((saved.custom && !entry.custom) ||
          (saved.custom === entry.custom && (saved.published > entry.published ||
            (saved.time > entry.time && saved.published === entry.published))))) return;
      await window.Otzaria.call('storage.set', { key, value: entry });
    } catch { /* The decoded icon remains usable even when storage is full. */ }
  }

  function storeAllowed() {
    return storeCacheAllowed() && !hostOffline && navigator.onLine !== false;
  }

  // A connected computer can still be in Otzaria's explicit offline mode.
  // Ignore delayed connectivity replies after the mode or permissions change.
  async function refreshStoreConnectivity() {
    const generation = ++connectivityGeneration;
    storeConnectivityPending = false;
    if (!useStoreIcons() || !grantedPermissions.has('network.access') || navigator.onLine === false) {
      hostConnectivityKnown = false;
      return syncStoreIcons();
    }
    if (!runtimeBackgroundActive()) return;
    hostConnectivityKnown = false;
    stopStoreRequests();
    storeConnectivityPending = true;
    // Start restoring icons while the connectivity request is in flight.
    void syncStoreIcons();
    try {
      const info = unwrapHostResponse(await window.Otzaria.call('app.getConnectivity', {}));
      if (generation !== connectivityGeneration) return;
      hostOffline = info?.isOfflineMode === true || info?.isOnline === false ||
        (info?.isOnline !== true && info?.hasNetwork !== true);
    } catch {
      if (generation !== connectivityGeneration) return;
      hostOffline = true;
    }
    hostConnectivityKnown = true;
    storeConnectivityPending = false;
    return syncStoreIcons();
  }

  function stopStoreRequests() {
    clearTimeout(storeRetryTimer);
    storeRetryTimer = null;
    storeSyncPending = false;
    storeRequest?.abort();
    storeRequest = null;
  }

  async function fetchStoreCatalog(signal) {
    const stream = window.Otzaria.call('network.fetchStream', { url: STORE_ORIGIN + '/api/plugins' });
    const iterator = stream[Symbol.asyncIterator]();
    const cancel = () => { void Promise.resolve(iterator.return?.()).catch(() => {}); };
    signal.addEventListener('abort', cancel, { once: true });
    let ok = false, body = '', done = false;
    try {
      while (!signal.aborted) {
        const step = await iterator.next();
        if (step.done) { done = true; break; }
        const chunk = step.value;
        if (chunk?.type === 'response') ok = chunk.ok === true || (chunk.status >= 200 && chunk.status < 300);
        if (chunk?.type === 'data') {
          body += String(chunk.body || '');
          if (body.length > 2 * 1024 * 1024) throw new Error('Store catalog too large');
        }
      }
      if (!done || !ok || signal.aborted) throw new Error('Store catalog unavailable');
      const list = JSON.parse(body);
      if (!Array.isArray(list)) throw new Error('Invalid Store catalog');
      return catalogPluginIndexes(list);
    } finally {
      signal.removeEventListener('abort', cancel);
      if (!done && !signal.aborted) cancel();
    }
  }

  function storeIconUrl(record) {
    const value = String(record?.image || '').trim();
    if (!value) return STORE_ORIGIN + '/logo.webp';
    if (!value.startsWith('/') && !value.startsWith(STORE_ORIGIN + '/')) return null;
    try {
      const url = new URL(value, STORE_ORIGIN);
      return url.origin === STORE_ORIGIN && !url.username && !url.password ? url.href : null;
    } catch { return null; }
  }

  // The Store serves smaller WebP previews for these endpoints. The path
  // itself stays the same after an update, so key it by the public revision.
  function storeImageUrl(record, fullSize) {
    const source = storeIconUrl(record);
    if (!source) return null;
    const url = new URL(source);
    if (/^\/api\/plugins\/[a-f0-9]{24}\/image$/i.test(url.pathname)) {
      if (fullSize) url.searchParams.delete('size');
      else url.searchParams.set('size', 'card');
      const version = record.updatedAt || record.version;
      if (version) url.searchParams.set('v', String(version));
      // The public catalog rounds updatedAt to a day. Two versions can
      // therefore share that date and still require different thumbnails.
      if (record.updatedAt && record.version) url.searchParams.set('version', String(record.version));
    }
    return url.href;
  }

  function hasVisibleStorePixels(pixels) {
    // Ignore transparent pixels, compression noise and near-white placeholders.
    // A white glyph on a transparent background is still a valid icon.
    let ink = 0, opaque = 0, clear = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const alpha = pixels[i + 3];
      if (alpha < 16) { clear++; continue; }
      if (alpha >= 192) opaque++;
      if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) < 245 && ++ink >= 8) return true;
    }
    return opaque >= 8 && clear > pixels.length / 40;
  }

  // A plain cross-origin <img> can fire load for a blank placeholder and
  // taints the canvas. Read the SDK's temporary, plugin-scoped image instead.
  async function readStoreThumbnail(url, signal) {
    let file, token, objectUrl, timeout;
    const image = document.createElement('img');
    const cancel = () => image.removeAttribute('src');
    signal.addEventListener('abort', cancel, { once: true });
    try {
      try {
        file = unwrapHostResponse(await window.Otzaria.call('network.fetchFile', {
          url, timeoutMs: 10000, maxBytes: 2 * 1024 * 1024
        }));
        if (!file?.url || !file.token) return null;
        const local = new URL(file.url);
        if (local.protocol !== 'http:' || local.hostname !== '127.0.0.1' || !local.port ||
            local.username || local.password || !/^[a-zA-Z0-9_-]{1,128}$/.test(file.token) ||
            local.pathname !== '/f/book-home/' + file.token) return null;
        token = file.token;
      } catch (error) {
        // Older hosts can only validate Store responses that allow CORS.
        if (!/not_supported|unknown_method|method_not_found/i.test(error?.code || error?.message)) throw error;
      }
      if (signal.aborted) return null;
      if (token) {
        const response = await fetch(file.url, { signal, redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!response.ok) return null;
        const blob = await response.blob();
        if (signal.aborted || !blob.size || blob.size > 2 * 1024 * 1024) return null;
        objectUrl = URL.createObjectURL(blob);
      } else {
        image.crossOrigin = 'anonymous';
      }
      image.referrerPolicy = 'no-referrer';
      timeout = setTimeout(cancel, 10000);
      image.src = objectUrl || url;
      await image.decode();
      if (signal.aborted || image.naturalWidth < 2 || image.naturalHeight < 2) return null;
      const canvas = document.createElement('canvas');
      const scale = 96 / Math.max(image.naturalWidth, image.naturalHeight);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      return hasVisibleStorePixels(pixels) ? canvas.toDataURL() : null;
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (token && grantedPermissions.has('fs.user_files.read')) {
        void window.Otzaria.call('fs.revokeFile', { token }).catch(() => {});
      }
    }
  }

  function scheduleStoreRetry(attempt) {
    const delay = [1500, 6000, 30000][attempt];
    if (!delay || !storeAllowed() || !runtimeBackgroundActive()) return;
    storeRetryTimer = setTimeout(() => {
      storeRetryTimer = null;
      if (attempt > 0) storeCatalog = null;
      void syncStoreIcons(attempt + 1);
    }, delay);
  }

  async function syncStoreIcons(attempt = 0) {
    if (!storeCacheAllowed()) {
      stopStoreRequests();
      storeCatalog = null;
      for (const icon of pluginShortcuts.querySelectorAll('[data-icon-source="store"]')) {
        storeCacheChecked.delete(icon);
        renderInstalledPluginToolIcon(icon, { toolTabIconName: icon.dataset.reportedIconName });
      }
      return;
    }
    if (!runtimeBackgroundActive()) return;
    if (!storeAllowed()) {
      stopStoreRequests();
      storeCatalog = null;
    }
    if (storeRetryTimer) return;
    if (storeRequest) { storeSyncPending = true; return; }
    const pending = [...pluginShortcuts.querySelectorAll('.plugin-shortcut-icon')];
    if (!pending.length) return;
    const request = new AbortController();
    const { signal } = request;
    storeRequest = request;
    let failed = false;
    const online = hostConnectivityKnown && storeAllowed();
    const timeout = setTimeout(() => {
      if (storeRequest === request) {
        stopStoreRequests();
        if (online) scheduleStoreRetry(attempt);
        else if (hostConnectivityKnown && storeAllowed()) void syncStoreIcons();
      }
    }, 15000);
    try {
      await restoreStoreThumbnails(pending, signal);
      if (!online || signal.aborted || !storeAllowed()) return;
      if (!storeCatalog || Date.now() - storeCatalogTime >= 5 * 60 * 1000) {
        const indexes = await fetchStoreCatalog(signal);
        if (signal.aborted) return;
        storeCatalog = indexes;
        storeCatalogTime = Date.now();
      }
      clearTimeout(timeout);
      const downloads = new Map();
      const worker = async () => {
        while (pending.length && !signal.aborted) {
          const node = pending.shift();
          if (!node.isConnected) continue;
          const button = node.closest('.plugin-shortcut');
          const record = findCatalogPlugin({ pluginId: button.dataset.pluginId, name: button.dataset.pluginName }, storeCatalog);
          const url = storeImageUrl(record, attempt % 2 === 1);
          if (!url) continue;
          const revision = JSON.stringify([record?.image, record?.updatedAt, record?.version, button.dataset.pluginVersion]);
          const previous = node.dataset.iconSource === 'store' && node.firstElementChild?.naturalWidth
            ? storeThumbnails.get(node) : null;
          const time = Date.now();
          if (storeImageCurrent(previous, record, revision, time)) continue;
          if (!downloads.has(url)) downloads.set(url, readStoreThumbnail(url, signal).catch(() => null));
          const src = await downloads.get(url);
          if (signal.aborted || !node.isConnected || !storeAllowed()) continue;
          const entry = { src, revision, time, custom: !!String(record?.image || '').trim(), published: Date.parse(record?.updatedAt) || 0 };
          if (!src || !await displayStoreThumbnail(node, entry, signal)) { failed = true; continue; }
          await rememberStoreThumbnail(node, entry, signal);
        }
      };
      // Otzaria allows at most three simultaneous temporary downloads per plugin.
      await Promise.all(Array.from({ length: Math.min(3, pending.length) }, worker));
    } catch {
      failed = true;
    } finally {
      clearTimeout(timeout);
      if (storeRequest === request) {
        storeRequest = null;
        const resync = storeSyncPending;
        storeSyncPending = false;
        if (failed) scheduleStoreRetry(attempt);
        else if (resync) void syncStoreIcons();
      }
    }
  }

  window.addEventListener('offline', refreshStoreConnectivity);
  window.addEventListener('online', refreshStoreConnectivity);

  function installedPluginKey(plugin) {
    const id = String(plugin?.pluginId || '').trim();
    return id ? `id:${id}` : `name:${String(plugin?.name || '').trim()}`;
  }

  function ensureHiddenPluginPreferences() {
    if (hiddenPluginPreferencesLoaded) return Promise.resolve(true);
    if (hiddenPluginPreferencesPromise) return hiddenPluginPreferencesPromise;
    const request = Promise.resolve().then(() =>
      window.Otzaria.call('storage.get', { key: HIDDEN_PLUGIN_KEYS_STORAGE })
    ).then((response) => {
      const saved = unwrapHostResponse(response);
      if (saved != null && !Array.isArray(saved)) throw new Error('Invalid hidden plugin preferences');
      hiddenPluginKeys = new Set((saved || []).filter((key) => typeof key === 'string' &&
        (key.startsWith('id:') || key.startsWith('name:')) && key.length > 3));
      hiddenPluginPreferencesLoaded = true;
      return true;
    }).catch((error) => {
      console.warn('[home-page] Hidden plugin preferences could not be loaded', error);
      return false;
    }).finally(() => {
      if (hiddenPluginPreferencesPromise === request) hiddenPluginPreferencesPromise = null;
    });
    hiddenPluginPreferencesPromise = request;
    return request;
  }

  function hiddenPluginWrappers() {
    return [...pluginShortcuts.querySelectorAll('.plugin-shortcut-wrap[data-user-hidden="true"]')];
  }

  function applyHiddenPluginVisibility() {
    let count = 0;
    for (const wrapper of pluginShortcuts.querySelectorAll('.plugin-shortcut-wrap')) {
      const hidden = !homeSettings.showAll && hiddenPluginKeys.has(wrapper.dataset.pluginKey);
      wrapper.querySelector('.plugin-more').classList.toggle('hidden', homeSettings.showAll);
      wrapper.dataset.userHidden = String(hidden);
      wrapper.classList.toggle('hidden', hidden);
      if (hidden) count++;
    }
    showHiddenPluginsWrap.classList.toggle('hidden', count === 0);
    // Never rebuild shortcut/icon nodes when hiding or restoring them.
    if (hiddenPluginsDialog.open) renderHiddenPluginChoices();
  }

  function selectedHiddenPluginKeys() {
    return [...hiddenPluginsGrid.querySelectorAll('input[data-plugin-key]:checked')]
      .map((checkbox) => checkbox.dataset.pluginKey);
  }

  function updateHiddenPluginsShowButton() {
    hiddenPluginsShowButton.disabled = hiddenPluginPreferencesSaving || !selectedHiddenPluginKeys().length;
  }

  function hiddenPluginPreview(icon) {
    const preview = icon.cloneNode(true);
    preview.classList.add('hidden-plugin-preview');
    preview.setAttribute('aria-hidden', 'true');
    return preview;
  }

  function updateHiddenPluginPreview(icon) {
    if (!hiddenPluginsDialog.open) return;
    const key = icon.closest('.plugin-shortcut-wrap')?.dataset.pluginKey;
    if (!key) return;
    for (const choice of hiddenPluginsGrid.children) {
      if (choice.dataset.pluginKey === key) {
        choice.querySelector('.hidden-plugin-preview')?.replaceWith(hiddenPluginPreview(icon));
        break;
      }
    }
  }

  function renderHiddenPluginChoices() {
    const selected = new Set(selectedHiddenPluginKeys());
    const hidden = hiddenPluginWrappers();
    const fragment = document.createDocumentFragment();
    for (const wrapper of hidden) {
      const button = wrapper.querySelector('.plugin-shortcut');
      const icon = button.querySelector('.plugin-shortcut-icon');
      const choice = document.createElement('label');
      choice.className = 'hidden-card-choice hidden-plugin-choice';
      choice.dataset.pluginKey = wrapper.dataset.pluginKey;
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = 'hidden-card-choice-checkbox';
      checkbox.dataset.pluginKey = wrapper.dataset.pluginKey;
      checkbox.checked = selected.has(wrapper.dataset.pluginKey);
      checkbox.addEventListener('change', updateHiddenPluginsShowButton);
      const name = document.createElement('span');
      name.className = 'hidden-card-choice-name';
      name.dataset.i18nSkip = '';
      name.textContent = button.dataset.pluginName;
      choice.append(checkbox, hiddenPluginPreview(icon), name);
      fragment.append(choice);
    }
    hiddenPluginsGrid.replaceChildren(fragment);
    hiddenPluginsEmpty.classList.toggle('hidden', hidden.length > 0);
    hiddenPluginsGrid.classList.toggle('hidden', hidden.length === 0);
    updateHiddenPluginsShowButton();
  }

  function openHiddenPluginsDialog() {
    closeCardActionsMenus();
    renderHiddenPluginChoices();
    if (!hiddenPluginWrappers().length) return;
    hiddenPluginsDialog.showModal();
    showHiddenPluginsButton.setAttribute('aria-expanded', 'true');
    (hiddenPluginsGrid.querySelector('input') || hiddenPluginsCancelButton).focus({ preventScroll: true });
  }

  function closeHiddenPluginsDialog() {
    if (hiddenPluginsDialog.open) hiddenPluginsDialog.close();
    hiddenPluginsGrid.replaceChildren();
    showHiddenPluginsButton.setAttribute('aria-expanded', 'false');
    const target = homeNavVisible(showHiddenPluginsButton) ? showHiddenPluginsButton : homeNavPluginItems()[0] || input;
    target.focus({ preventScroll: true });
  }

  async function changeHiddenPluginPreferences(keys, hide) {
    if (homeSettings.showAll || hiddenPluginPreferencesSaving) return false;
    hiddenPluginPreferencesSaving = true;
    updateHiddenPluginsShowButton();
    try {
      if (!await ensureHiddenPluginPreferences()) throw new Error('Preferences not loaded');
      const next = new Set(hiddenPluginKeys);
      for (const key of keys) {
        if (hide) next.add(key);
        else next.delete(key);
      }
      // Persist before changing the visible state. If storage fails, keep the
      // previous list and do not overwrite a preference we could not read.
      const saved = unwrapHostResponse(await window.Otzaria.call('storage.set', {
        key: HIDDEN_PLUGIN_KEYS_STORAGE, value: [...next]
      }));
      if (saved === false) throw new Error('Preferences not saved');
      hiddenPluginKeys = next;
      notifyHomeTabs(HIDDEN_PLUGIN_KEYS_STORAGE);
      applyHiddenPluginVisibility();
      return true;
    } catch (error) {
      showPluginSnack(t('לא ניתן לשמור את תצוגת התוספים. נסה שוב.'));
      console.warn('[home-page] Hidden plugin preferences could not be saved', error);
      return false;
    } finally {
      hiddenPluginPreferencesSaving = false;
      updateHiddenPluginsShowButton();
    }
  }

  async function hidePluginFromHome(key) {
    if (await changeHiddenPluginPreferences([key], true)) {
      showHiddenPluginsButton.focus({ preventScroll: true });
    }
  }

  function openPluginActionsMenu(installedPlugin, anchor) {
    if (homeSettings.showAll) return;
    const wasOpen = anchor.getAttribute('aria-expanded') === 'true';
    closeCardActionsMenus();
    if (wasOpen) { anchor.focus({ preventScroll: true }); return; }
    const menu = document.createElement('div');
    menu.className = 'card-actions-menu plugin-actions-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', `${t('פעולות')} — ${installedPlugin.name}`);
    anchor.setAttribute('aria-expanded', 'true');
    menuAction(menu, 'הסתר תוסף זה', () => hidePluginFromHome(installedPluginKey(installedPlugin)));
    document.body.append(menu);
    const rect = anchor.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuRect.width - 8));
    const preferredTop = rect.bottom + 6;
    const top = preferredTop + menuRect.height > window.innerHeight - 8
      ? Math.max(8, rect.top - menuRect.height - 6) : preferredTop;
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.addEventListener('keydown', (event) => {
      if (['Escape', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
        closeCardActionsMenus();
        anchor.focus({ preventScroll: true });
      } else if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        menu.querySelector('button')?.focus();
      }
    });
    menu.querySelector('button')?.focus();
  }

  function createPluginShortcut(installedPlugin) {
    const wrapper = document.createElement('div');
    wrapper.className = 'plugin-shortcut-wrap';
    wrapper.dataset.pluginKey = installedPluginKey(installedPlugin);
    const button = document.createElement('button');
    const more = document.createElement('button');
    const icon = document.createElement('span');
    const name = document.createElement('span');

    const pluginName = String(installedPlugin?.name || '').trim();
    const hostIconName = String(installedPlugin?.toolTabIconName || '').trim()
      || 'puzzle_piece_24_regular';

    button.type = 'button';
    button.className = 'plugin-shortcut plugin-shortcut--launchable';
    button.setAttribute('aria-label', `פתח את ${pluginName}`);
    button.dataset.tooltip = `פתח את ${pluginName}`;
    button.dataset.toolTabIconName = hostIconName;
    button.dataset.reportedToolTabIconName = String(installedPlugin?.toolTabIconName || '');
    button.dataset.pluginId = String(installedPlugin?.pluginId || '').trim();
    button.dataset.pluginName = pluginName;
    button.dataset.pluginVersion = String(installedPlugin?.version || '');
    button.addEventListener('click', () => {
      void openInstalledPlugin(installedPlugin, button);
    });

    icon.className = 'plugin-shortcut-icon';

    renderInstalledPluginToolIcon(icon, installedPlugin);

    name.className = 'plugin-shortcut-name';
    name.setAttribute('data-i18n-skip', 'true');
    name.textContent = pluginName;
    button.append(icon, name);
    more.type = 'button';
    more.className = 'card-more plugin-more';
    more.textContent = '⋮';
    more.dataset.tooltip = 'פעולות';
    more.setAttribute('aria-label', `פעולות עבור ${pluginName}`);
    more.setAttribute('aria-haspopup', 'menu');
    more.setAttribute('aria-expanded', 'false');
    more.addEventListener('click', (event) => {
      event.stopPropagation();
      openPluginActionsMenu(installedPlugin, more);
    });
    button.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      openPluginActionsMenu(installedPlugin, more);
    });
    wrapper.append(button, more);
    return wrapper;
  }

  function renderInstalledPluginShortcuts(installed) {
    const fragment = document.createDocumentFragment();
    installed.forEach((plugin) => {
      fragment.append(createPluginShortcut(plugin));
    });
    pluginShortcuts.replaceChildren(fragment, showHiddenPluginsWrap);
    applyHiddenPluginVisibility();
    void syncPluginIconSources();
    pluginsStatus.textContent = installed.length ? '' : 'לא נמצאו תוספים מותקנים.';
  }



  function syncInstalledPluginShortcutsIncrementally() {
    if (!runtimeBackgroundActive()) return Promise.resolve();
    if (!pluginShortcutsInitializedThisInstance) return initializeInstalledPluginShortcutsOnce();
    if (pluginInstalledSyncPromise) {
      pluginInstalledSyncPending = true;
      return pluginInstalledSyncPromise;
    }
    const request = performInstalledPluginSync();
    pluginInstalledSyncPromise = request;
    void request.finally(() => {
      if (pluginInstalledSyncPromise !== request) return;
      pluginInstalledSyncPromise = null;
      const pending = pluginInstalledSyncPending;
      pluginInstalledSyncPending = false;
      if (pending && runtimeBackgroundActive()) void syncInstalledPluginShortcutsIncrementally();
    }).catch(() => {});
    return request;
  }

  function prepareInstalledPlugins(allInstalledPlugins) {
    studyLinksPluginInfo = allInstalledPlugins.find(
      (plugin) => String(plugin?.pluginId || '') === 'study-links'
    ) || null;
    studyLinksInstalled = Boolean(studyLinksPluginInfo && studyLinksPluginInfo?.enabled !== false);
    importStudyLinksButton.classList.toggle('hidden', !studyLinksInstalled);
    importStudyLinksButton.disabled = !studyLinksInstalled;
    importStudyLinksButton.dataset.tooltip = studyLinksInstalled && !studyLinksSupportsCardBridge()
      ? `גרסת שערי תורה נדרשת: ${MIN_STUDY_LINKS_BRIDGE_VERSION}`
      : '';
    return allInstalledPlugins.filter((plugin) => {
      const name = String(plugin?.name || '').trim();
      return name && name !== 'דף הבית' &&
        String(plugin?.pluginId || '').trim() !== 'book-home' &&
        plugin?.enabled !== false && plugin?.showInTools !== false;
    }).map((plugin) => ({ ...plugin, canLaunch: Boolean(String(plugin?.pluginId || '').trim()) }));
  }

  async function performInstalledPluginSync() {
    const generation = runtimeGeneration;
    const current = () => generation === runtimeGeneration && runtimeBackgroundActive();
    try {
      const response = unwrapHostResponse(await window.Otzaria.call('plugin.listInstalled', {}));
      if (!current()) return;
      if (!Array.isArray(response)) throw new Error('Installed plugin list is unavailable');
      const installed = prepareInstalledPlugins(response);
      await ensureHiddenPluginPreferences();
      if (!current()) return;
      const existing = new Map([...pluginShortcuts.querySelectorAll('.plugin-shortcut-wrap')]
        .map(wrapper => [wrapper.dataset.pluginKey, wrapper]));
      const live = new Set();
      let storeChanged = false;
      const fragment = document.createDocumentFragment();
      for (const plugin of installed) {
        const key = installedPluginKey(plugin);
        live.add(key);
        const wrapper = existing.get(key);
        if (!wrapper) {
          storeChanged = true;
          fragment.append(createPluginShortcut(plugin));
          continue;
        }
        const button = wrapper.querySelector('.plugin-shortcut');
        const icon = button.querySelector('.plugin-shortcut-icon');
        const version = String(plugin.version || '');
        const label = String(plugin.name || '').trim();
        if (button.dataset.pluginVersion !== version || button.dataset.pluginName !== label) {
          storeChanged = true;
          button.dataset.pluginVersion = version;
          button.dataset.pluginName = label;
          button.querySelector('.plugin-shortcut-name').textContent = label;
          button.dataset.tooltip = 'פתח את ' + label;
          button.setAttribute('aria-label', button.dataset.tooltip);
          if (icon.dataset.iconSource === 'initial') renderInstalledPluginToolIcon(icon, plugin);
        }
        const name = String(plugin.toolTabIconName || '');
        if (icon.dataset.reportedIconName !== name) {
          button.dataset.reportedToolTabIconName = name;
          button.dataset.toolTabIconName = name || 'puzzle_piece_24_regular';
          if (icon.dataset.iconSource === 'store') icon.dataset.reportedIconName = name;
          else renderInstalledPluginToolIcon(icon, plugin);
        }
      }
      for (const [key, wrapper] of existing) {
        if (!live.has(key)) wrapper.remove();
      }
      if (storeChanged) {
        stopStoreRequests();
        storeCatalog = null;
      }
      pluginShortcuts.append(fragment, showHiddenPluginsWrap);
      applyHiddenPluginVisibility();
      void syncPluginIconSources();
      pluginsStatus.textContent = installed.length ? '' : 'לא נמצאו תוספים מותקנים.';
    } catch (error) {
      console.warn('[home-page] Could not sync installed plugins incrementally', error);
    }
  }

  async function syncGrantedPermissions(payloadPermissions = null) {
    if (Array.isArray(payloadPermissions)) {
      permissionsRevision += 1;
      grantedPermissions = new Set(payloadPermissions.map(String));
    } else {
      const revision = permissionsRevision;
      try {
        const data = unwrapHostResponse(await window.Otzaria.call('app.getGrantedPermissions', {}));
        if (revision === permissionsRevision && Array.isArray(data?.permissions)) grantedPermissions = new Set(data.permissions.map(String));
      } catch (error) {
        console.warn('[home-page] Could not refresh granted permissions', error);
      }
    }
    return grantedPermissions;
  }

  async function loadInstalledPluginShortcuts() {
    if (!runtimeBackgroundActive()) return false;
    const generation = runtimeGeneration;
    const sequence = ++pluginListLoadSequence;
    const current = () => generation === runtimeGeneration && sequence === pluginListLoadSequence && runtimeBackgroundActive();
    pluginsStatus.textContent = 'טוען תוספים…';
    try {
      const [response] = await Promise.all([
        window.Otzaria.call('plugin.listInstalled', {}),
        ensureHiddenPluginPreferences()
      ]);
      if (!current()) return false;
      const data = unwrapHostResponse(response);
      if (!Array.isArray(data)) throw new Error('Installed plugin list is unavailable');
      renderInstalledPluginShortcuts(prepareInstalledPlugins(data));
      return true;
    } catch (error) {
      if (!current()) return false;
      // An unavailable installed list must not be replaced by unrelated Store
      // entries, which do not provide authoritative tool icon names.
      pluginsStatus.textContent = 'רשימת התוספים אינה זמינה בגרסת אוצריא הנוכחית.';
      console.warn('[home-page] Installed plugin list is unavailable', error);
      return false;
    }
  }

  function historyIdentity(book) {
    const external = normalizeCardExternalIdentity(book?.external);
    if (external) return `external:${external.provider}:${String(external.id)}`;
    const id = numericBookId(book?.id);
    const type = String(book?.type || '');
    const source = String(book?.source || '').trim();
    if (id !== null) return `${source || 'unknown'}:${type}:${id}`;
    return `${source || 'unknown'}:${type}:${String(book?.bookId || book?.title || book?.book || '')}`;
  }

  function historyIdentityAliases(book) {
    const external = normalizeCardExternalIdentity(book?.external);
    if (external) return [`external:${external.provider}:${String(external.id)}`];
    const id = numericBookId(book?.id);
    const type = String(book?.type || '');
    const source = String(book?.source || '').trim();
    if (id !== null) {
      const weak = `*:${type}:${id}`;
      return source ? [`${source}:${type}:${id}`, weak] : [weak];
    }
    const bookId = String(book?.bookId || book?.title || book?.book || '');
    if (!bookId) return [];
    const weak = `*:${type}:${bookId}`;
    return source ? [`${source}:${type}:${bookId}`, weak] : [weak];
  }

  function normalizeHistoryBook(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = numericBookId(raw.id);
    const title = String(raw.title || raw.book || raw.bookId || '').trim();
    const bookId = String(raw.bookId || raw.book || raw.title || '').trim();
    if (!title || (id === null && !bookId)) return null;
    return {
      id,
      type: String(raw.type || 'text'),
      bookId,
      title,
      index: Math.max(0, Math.trunc(Number(raw.index) || 0)),
      ref: String(raw.ref || raw.currentRef || '').trim(),
      categoryPath: String(raw.categoryPath || '').trim(),
      source: String(raw.source || '').trim(),
      external: raw.external || null
    };
  }

  function closedHistoryLocation(book) {
    return `${positionUnit(book.type)} ${book.index + 1}`;
  }

  function historyBookTypeLabel(type) {
    return ({ text: 'טקסט', pdf: 'PDF', epub: 'EPUB', docx: 'DOCX', external: 'ספר חיצוני' })[type] || type;
  }

  function renderClosedHistory(books) {
    const visibleBooks = books.slice(0, closedHistoryVisibleLimit);
    const renderKey = JSON.stringify(visibleBooks.map((book) => [
      historyIdentity(book), book.index, book.categoryPath, book.ref
    ]));
    if (renderKey === closedHistoryRenderKey) {
      closedHistoryLoadMoreButton.classList.toggle('hidden', books.length <= visibleBooks.length);
      return;
    }
    closedHistoryRenderKey = renderKey;
    closedHistoryList.replaceChildren();
    const fragment = document.createDocumentFragment();
    visibleBooks.forEach((book) => {
      const button = document.createElement('button');
      const info = document.createElement('span');
      const title = document.createElement('span');
      const type = document.createElement('span');
      const heading = document.createElement('span');
      const path = document.createElement('span');
      const location = document.createElement('span');
      button.type = 'button';
      button.className = 'closed-history-item';
      button.dataset.tooltip = `פתח את ${book.title} ב${closedHistoryLocation(book)}`;
      title.className = 'closed-history-item-title';
      title.textContent = book.title;
      type.className = 'closed-history-item-type';
      type.textContent = historyBookTypeLabel(book.type);
      heading.className = 'closed-history-item-heading';
      heading.append(title, type);
      path.className = 'closed-history-item-path';
      path.textContent = book.categoryPath || (book.external ? 'ספרייה חיצונית' : 'ללא נתיב בספרייה');
      location.className = 'closed-history-item-location';
      location.textContent = closedHistoryLocation(book);
      info.append(heading, path, location);
      button.append(info);
      button.addEventListener('click', async () => {
        button.disabled = true;
        closedHistoryStatus.textContent = `פותח את „${book.title}”…`;
        try {
          const response = await window.Otzaria.call('reader.openBook', cardBookOpenPayload(book, book.index, true));
          if (unwrapHostResponse(response) !== true) throw new Error('reader.openBook returned false');
          closedHistoryStatus.textContent = '';
          await closeHomeAfterNavigation();
        } catch (error) {
          closedHistoryStatus.textContent = 'פתיחת הספר נכשלה.';
          button.disabled = false;
          console.error('[home-page] Closed history book opening failed', error);
        }
      });
      fragment.append(button);
    });
    closedHistoryList.append(fragment, closedHistoryLoadMoreButton);
    closedHistoryLoadMoreButton.classList.toggle('hidden', books.length <= visibleBooks.length);
    closedHistoryLoadMoreButton.disabled = false;
  }

  function closedHistoryPanelContains(target) {
    return !!target && (target === closedHistoryList || target === closedHistoryLoadMoreButton || target === refreshClosedHistoryButton || target.closest?.('.closed-history-panel'));
  }

  const closedHistoryPanel = document.querySelector('.closed-history-panel');
  function resetClosedHistoryExpansion() {
    if (closedHistoryVisibleLimit === 10) return;
    closedHistoryVisibleLimit = 10;
    renderClosedHistory(closedHistoryBooks);
  }
  // Leaving the history panel with the pointer or keyboard is not a navigation
  // action. Reset only after an actual click in another area of the plugin.
  document.addEventListener('click', (event) => {
    if (!closedHistoryPanel.contains(event.target)) resetClosedHistoryExpansion();
  }, true);

  function runtimeBackgroundActive() {
    return !runtimePaused && !pluginSuspended && document.visibilityState !== 'hidden';
  }

  function readCurrentReaderState() {
    if (!runtimeBackgroundActive()) return Promise.reject(new Error('Reader state refresh is paused'));
    if (readerStatePromise) {
      if (readerStateRequestGeneration === runtimeGeneration) return readerStatePromise;
      const generation = runtimeGeneration;
      // Wait out the old non-cancellable RPC, then read a current snapshot.
      // Never publish a pre-suspend response into a new activation.
      return readerStatePromise.catch(() => null).then(() => {
        if (generation !== runtimeGeneration || !runtimeBackgroundActive()) throw new Error('Reader state refresh is paused');
        return readCurrentReaderState();
      });
    }
    readerStateRequestGeneration = runtimeGeneration;
    const request = Promise.resolve().then(() => window.Otzaria.call('reader.getCurrentState', {}));
    readerStatePromise = request;
    void request.finally(() => {
      if (readerStatePromise === request) readerStatePromise = null;
    }).catch(() => {});
    return request;
  }

  function loadClosedHistory({ force = false, resetExpansion = false, stateResponse } = {}) {
    if (!runtimeBackgroundActive()) return Promise.resolve();
    if (resetExpansion) closedHistoryVisibleLimit = 10;
    const options = { force, resetExpansion, stateResponse };
    if (closedHistoryRefreshPromise) {
      // Event storms share one active refresh and, at most, its latest follow-up.
      closedHistoryRefreshPending = {
        ...options,
        resetExpansion: resetExpansion || closedHistoryRefreshPending?.resetExpansion === true,
        stateResponse: stateResponse ?? closedHistoryRefreshPending?.stateResponse
      };
      return closedHistoryRefreshPromise;
    }
    if (!force && Date.now() - lastClosedHistoryRefresh < 400) return Promise.resolve();
    const generation = runtimeGeneration;
    const request = (async () => {
      let next = options;
      while (next && generation === runtimeGeneration && runtimeBackgroundActive()) {
        closedHistoryRefreshPending = null;
        await refreshClosedHistoryOnce(next, generation);
        next = closedHistoryRefreshPending;
      }
    })();
    closedHistoryRefreshPromise = request;
    void request.finally(() => {
      if (closedHistoryRefreshPromise !== request) return;
      closedHistoryRefreshPromise = null;
      const pending = closedHistoryRefreshPending;
      closedHistoryRefreshPending = null;
      if (pending && runtimeBackgroundActive()) void loadClosedHistory({ ...pending, force: true });
    }).catch(() => {});
    return request;
  }

  async function refreshClosedHistoryOnce({ resetExpansion = false, stateResponse: existingStateResponse }, generation) {
    lastClosedHistoryRefresh = Date.now();
    const sequence = ++closedHistorySequence;
    const current = () => sequence === closedHistorySequence && generation === runtimeGeneration && runtimeBackgroundActive();
    if (resetExpansion) closedHistoryVisibleLimit = 10;
    refreshClosedHistoryButton.disabled = true;
    if (!closedHistoryBooks.length) closedHistoryStatus.textContent = 'טוען היסטוריה…';
    try {
      const [historyResponse, stateResponse] = await Promise.all([
        window.Otzaria.call('history.list', { limit: CLOSED_HISTORY_LIMIT }),
        existingStateResponse ?? readCurrentReaderState()
      ]);
      if (!current()) return;
      const history = unwrapHostResponse(historyResponse);
      const state = unwrapHostResponse(stateResponse);
      openTabsSignature = currentOpenTabsSignature(state);
      const openIdentities = new Set(readerTabs(state).flatMap(historyIdentityAliases));
      const seen = new Set();
      let closed = (Array.isArray(history) ? history : [])
        .map(normalizeHistoryBook).filter(Boolean)
        .filter((book) => {
          const identity = historyIdentity(book);
          if (seen.has(identity) || historyIdentityAliases(book).some((alias) => openIdentities.has(alias))) return false;
          seen.add(identity);
          return true;
        });
      const missing = closed.map((book, index) => ({ book, index })).filter(({ book }) => !book.categoryPath);
      if (missing.length && current()) {
        try {
          const resolved = unwrapHostResponse(await window.Otzaria.call('library.resolveBooks', {
            items: missing.map(({ book }) => book.id !== null
              ? { id: book.id, type: book.type, ...(book.source ? { source: book.source } : {}) }
              : book.external ? { external: book.external }
                : { bookId: book.bookId, type: book.type, ...(book.source ? { source: book.source } : {}) })
          }));
          if (!current()) return;
          if (Array.isArray(resolved)) missing.forEach(({ index }, i) => {
            closed[index] = { ...closed[index], categoryPath: String(resolved[i]?.categoryPath || '').trim() };
          });
        } catch (error) {
          if (current()) console.warn('[home-page] Closed history paths could not be resolved', error);
        }
      }
      if (!current()) return;
      closedHistoryBooks = closed;
      renderClosedHistory(closed);
      closedHistoryStatus.textContent = closed.length ? '' : 'אין כרגע ספרים סגורים בהיסטוריה.';
    } catch (error) {
      if (!current()) return;
      // Retain usable history during a temporary host failure.
      closedHistoryStatus.textContent = 'לא ניתן לטעון את היסטוריית הספרים.';
      console.warn('[home-page] Closed history loading failed', error);
    } finally {
      if (sequence === closedHistorySequence) refreshClosedHistoryButton.disabled = false;
    }
  }

  function currentOpenTabsSignature(state) {
    return readerTabs(state).map(historyIdentity).sort().join('|');
  }

  function stopClosedBooksMonitor() {
    closedBooksMonitorEnabled = false;
    closedBooksMonitorGeneration += 1;
    if (closedBooksMonitorTimer !== null) clearTimeout(closedBooksMonitorTimer);
    closedBooksMonitorTimer = null;
  }

  function scheduleClosedBooksMonitor(delay, generation) {
    if (!closedBooksMonitorEnabled || generation !== closedBooksMonitorGeneration ||
        !runtimeBackgroundActive() || closedBooksMonitorRunning || closedBooksMonitorTimer !== null) return;
    closedBooksMonitorTimer = setTimeout(() => {
      closedBooksMonitorTimer = null;
      void monitorClosedBooks(generation);
    }, delay);
    closedBooksMonitorTimer?.unref?.();
  }

  async function monitorClosedBooks(generation) {
    if (!closedBooksMonitorEnabled || generation !== closedBooksMonitorGeneration ||
        closedBooksMonitorRunning || !runtimeBackgroundActive()) return;
    closedBooksMonitorRunning = true;
    try {
      const response = await readCurrentReaderState();
      if (!closedBooksMonitorEnabled || generation !== closedBooksMonitorGeneration || !runtimeBackgroundActive()) return;
      const signature = currentOpenTabsSignature(unwrapHostResponse(response));
      const changed = openTabsSignature !== null && signature !== openTabsSignature;
      closedBooksMonitorDelay = changed ? 1500 : Math.min(15000, Math.max(1500, closedBooksMonitorDelay * 2));
      if (changed) void loadClosedHistory({ force: true, stateResponse: response });
      openTabsSignature = signature;
    } catch (error) {
      closedBooksMonitorDelay = Math.min(15000, Math.max(3000, closedBooksMonitorDelay * 2));
      console.warn('[home-page] Open tabs monitor failed', error);
    } finally {
      closedBooksMonitorRunning = false;
      // A stopped monitor cannot restart itself when an old RPC completes.
      if (closedBooksMonitorEnabled) scheduleClosedBooksMonitor(
        generation === closedBooksMonitorGeneration ? closedBooksMonitorDelay : 250,
        closedBooksMonitorGeneration);
    }
  }

  function startClosedBooksMonitor() {
    stopClosedBooksMonitor();
    if (!runtimeBackgroundActive()) return;
    closedBooksMonitorEnabled = true;
    closedBooksMonitorDelay = 1500;
    scheduleClosedBooksMonitor(250, closedBooksMonitorGeneration);
  }

  async function cancelActiveContentSearch({ showMessage = false } = {}) {
    searchUI('scan-more').classList.add('hidden');
    contentSearchSequence += 1;
    const operation = contentSearchOperation;
    if (operation) {
      operation.counting = false;
      operation.cancelled = true;
      for (const timer of operation.timers) clearTimeout(timer);
      operation.timers.clear();
      for (const cancel of operation.cancelWaiters) cancel();
      operation.cancelWaiters.clear();
      for (const iterator of [...operation.streams]) closeContentIterator(iterator, operation);
      for (const worker of [...operation.workers]) worker.cancel();
    }
    // Cover an iterator created by an older integration path as well.
    if (activeContentIterator) closeContentIterator(activeContentIterator, operation);
    activeContentIterator = null;
    resetContentSearchRenderQueue();
    contentSearchLoadingMore = false;
    contentSearchResults.setAttribute('aria-busy', 'false');
    if (showMessage) contentSearchStatus.textContent = 'החיפוש הושהה. אפשר להפעיל אותו שוב מהשדה.';
    updateContentSearchPagination();
  }

  function setStatus(message = '', isError = false) {
    status.textContent = message;
    status.classList.toggle('error', isError);
  }

  function clearResults() {
    clearTimeout(debounceTimer);
    if (status.textContent === 'מחפש…') setStatus('');
    searchSequence += 1;
    currentBooks = [];
    activeResultIndex = -1;
    results.replaceChildren();
    results.classList.add('hidden');
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  let lastHostTheme = null;

  function currentThemeColor(cssVariable, fallback = '') {
    try {
      const value = getComputedStyle(document.documentElement).getPropertyValue(cssVariable).trim();
      if (value) return value;
    } catch (_) {}
    return fallback;
  }

  function applyTheme(theme) {
    if (!theme?.colorScheme || !Object.keys(theme.colorScheme).length) return;
    lastHostTheme = theme;

    const root = document.documentElement;
    const cs = theme.colorScheme;
    const colorRoles = {
      primary: cs.primary,
      'on-primary': cs.onPrimary,
      'primary-container': cs.primaryContainer,
      'on-primary-container': cs.onPrimaryContainer,
      surface: cs.surface,
      'on-surface': cs.onSurface,
      'on-surface-variant': cs.onSurfaceVariant,
      'surface-container': cs.surfaceContainer,
      'surface-container-high': cs.surfaceContainerHigh,
      'surface-container-highest': cs.surfaceContainerHighest,
      outline: cs.outline,
      'outline-variant': cs.outlineVariant,
      error: cs.error,
      shadow: cs.shadow,
      scrim: cs.scrim
    };

    // A partial dark theme must not inherit light surfaces left by the previous host event.
    for (const key of Array.from(root.style)) {
      if (key.startsWith('--color-') || key.startsWith('--surface-')) root.style.removeProperty(key);
    }
    // Mirror every Material color role supplied by Otzaria. Existing CSS uses
    // the standard roles, while future host roles become available automatically.
    for (const [key, value] of Object.entries(cs)) {
      if (!value || typeof value !== 'string') continue;
      const kebab = key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
      root.style.setProperty(`--color-${kebab}`, value);
    }
    Object.entries(colorRoles).forEach(([name, value]) => {
      if (value) root.style.setProperty(`--color-${name}`, value);
    });
    root.dataset.themeMode = String(theme.mode || 'light');
    root.style.colorScheme = theme.mode === 'dark' ? 'dark' : 'light';

    // Otzaria 0.9.98 exposes the Material color roles and Rubik UI font.
    // Newer hosts may additionally expose surfaces, shape, spacing and density;
    // consume those tokens when present and retain safe 0.9.98 fallbacks.
    if (theme.surfaces) {
      if (theme.surfaces.panel) root.style.setProperty('--surface-panel', theme.surfaces.panel);
      if (theme.surfaces.card) root.style.setProperty('--surface-card', theme.surfaces.card);
      if (theme.surfaces.topBar) root.style.setProperty('--surface-top-bar', theme.surfaces.topBar);
    }
    if (Number.isFinite(Number(theme.radius)) && Number(theme.radius) > 0) {
      root.style.setProperty('--radius', `${Number(theme.radius)}px`);
    }
    if (theme.spacing && typeof theme.spacing === 'object') {
      for (const [key, value] of Object.entries(theme.spacing)) {
        if (Number.isFinite(Number(value)) && Number(value) >= 0) {
          root.style.setProperty(`--space-${key}`, `${Number(value)}px`);
        }
      }
    }
    if (theme.density && typeof theme.density === 'object') {
      if (Number.isFinite(Number(theme.density.topBarHeight))) {
        root.style.setProperty('--top-bar-height', `${Number(theme.density.topBarHeight)}px`);
      }
      if (Number.isFinite(Number(theme.density.fieldHeight))) {
        root.style.setProperty('--field-height', `${Number(theme.density.fieldHeight)}px`);
      }
      root.dataset.density = theme.density.compact === true ? 'compact' : 'comfortable';
    }

    if (theme.typography) {
      const typography = theme.typography;
      if (typography.uiFont) {
        // 0.9.99+ supplies the exact host UI font stack; 0.9.98 supplies
        // uiFontFamily (Rubik). Prefer the stack when available.
        root.style.setProperty('--font-ui', String(typography.uiFont));
      } else if (typography.uiFontFamily) {
        root.style.setProperty(
          '--font-ui',
          `'${String(typography.uiFontFamily).replaceAll("'", '')}', system-ui, sans-serif`
        );
      }
      if (typography.fontFamily) {
        root.style.setProperty(
          '--font-main',
          `'${String(typography.fontFamily).replaceAll("'", '')}', 'David', serif`
        );
      }
      if (Number.isFinite(typography.fontSize)) {
        // fontSize belongs to the book reader, not the plugin's controls.
        // Keep the interface at Otzaria's compact UI scale and size only
        // the rich card editor relative to the reader setting.
        root.style.setProperty('--reading-font-size', `${typography.fontSize}px`);

        // בדיוק כמו שערי תורה:
        // ממשק עורך הכרטיסים קטן מגודל הטקסט של הספר,
        // ומוגבל לטווח 14–18px.
        const hostFontSize = Number(typography.fontSize);
        const editorFontSize = Math.min(18, Math.max(14, hostFontSize * 0.68));
        root.style.setProperty(
          '--card-editor-font-size',
          `${Number(editorFontSize.toFixed(1))}px`
        );
      }
      if (Number.isFinite(typography.lineHeight)) {
        root.style.setProperty('--reading-line-height', String(typography.lineHeight));

        // אותה הגבלת line-height שבה משתמש שערי תורה.
        const editorLineHeight = Math.min(
          1.65,
          Math.max(1.3, Number(typography.lineHeight))
        );
        root.style.setProperty(
          '--card-editor-line-height',
          String(editorLineHeight)
        );
      }
    }
  }

  function normalizeBooks(value) {
    if (!Array.isArray(value)) return [];
    return value.filter((book) => {
      return book &&
        (book.bookUid || book.bookId || numericBookId(book.id) !== null || book.external) &&
        typeof book.title === 'string';
    });
  }

  function normalizeSearchText(value) {
    return String(value || '')
      .normalize('NFKC')
      .replace(/[\\/\\\\]+/gu, ' ')
      .replace(/[״”]/gu, '"')
      .replace(/[׳’]/gu, "'")
      .replace(/[\u0591-\u05C7]/gu, '')
      .replace(/\s+/gu, ' ')
      .trim()
      .toLocaleLowerCase('he');
  }

  function libraryPathMatchesQuery(path, query) {
    const normalizedPath = normalizeSearchText(path);
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedPath || !normalizedQuery) return false;

    // A path is treated as a sequence of folder/book components.
    // This makes:
    //   "שולחן ערוך יורה דעה"
    // match:
    //   "שולחן ערוך\\יורה דעה\\קפג"
    // while still allowing ordinary multi-word folder names.
    const pathParts = String(path || '')
      .split(/[\\/]+/u)
      .map((part) => normalizeSearchText(part))
      .filter(Boolean);

    if (pathParts.length) {
      const joined = pathParts.join(' ');
      if (joined.includes(normalizedQuery)) return true;
    }

    return normalizedPath.includes(normalizedQuery);
  }

  function finderBookFolderKey(book) {
    // The reference resolver can return personal/file-backed books without a
    // stable numeric id. Keep their folder in the fallback identity so two
    // same-title books in different folders are not collapsed into one result.
    const raw = String(book?.categoryPath || book?.bookPath || book?.path || '').trim();
    return normalizeSearchText(raw).replace(/\s+/gu, ' ').trim();
  }

  function treeBookKey(book) {
    const uid = String(book?.bookUid || '').trim();
    if (uid) return 'uid:' + uid;
    if (book?.external?.provider && book.external.id != null) {
      return 'external:' + book.external.provider + ':' + book.external.id;
    }
    const id = numericBookId(book?.id);
    if (id !== null) return 'id:' + id + '|' + (book.type || '') + '|' + (book.source || '');
    return [
      `book:${String(book?.bookId || '')}`,
      `type:${String(book?.type || '')}`,
      `source:${String(book?.source || '')}`,
      `folder:${finderBookFolderKey(book)}`
    ].join('|');
  }

  function invalidateLibraryCaches() {
    libraryTreeSequence += 1;
    if (typeof invalidateEditorTocCache === 'function') invalidateEditorTocCache();
    libraryTreeCache = null;
    libraryTreePromise = null;
    libraryTreeExpiresAt = 0;
    libraryTreeUnavailable = false;
    libraryTreeRetryAfter = 0;
    libraryMetadataCache.clear();
    libraryMetadataBytes = 0;
  }

  async function flattenLibraryTree(node, parentPath = '', isCurrent = () => true, options = {}) {
    const output = [];
    const ranges = output.pathRanges = [];
    const folders = output.folders = [];
    output.byUid = new Map();
    let lastPath, range;
    const stack = [{ node, parentPath }];
    let characters = 0;
    let visited = 0;
    while (stack.length) {
      if (!isCurrent()) return [];
      const frame = stack.pop();
      const current = frame.node;
      if (!current || typeof current !== 'object') continue;
      const title = String(current.title || '').trim();
      const path = String(current.path || '').trim() || (frame.parentPath && title
        ? `${frame.parentPath}\\${title}` : title || frame.parentPath);
      if (options.directory && path && !Array.isArray(current.books)) {
        folders.push({ path, normalized: normalizeSearchText(path) });
      }
      if (++visited % 1024 === 0) {
        await new Promise(resolve => setTimeout(resolve, 0));
        if (!isCurrent()) return [];
      }
      for (const raw of Array.isArray(current.books) ? current.books : []) {
        if (!raw || typeof raw.title !== 'string') continue;
        const categoryPath = path || String(raw.categoryPath || raw.path || '');
        const book = {
          id: raw.id, bookUid: raw.bookUid, bookId: raw.bookId,
          title: raw.title, type: raw.type, source: raw.source,
          isUserBook: raw.isUserBook, external: raw.external ? { provider: raw.external.provider, id: raw.external.id } : undefined,
          categoryPath
        };
        if (options.seen) {
          const key = treeBookKey(book);
          if (options.seen.has(key)) continue;
          options.seen.add(key);
        }
        if (categoryPath !== lastPath) {
          lastPath = categoryPath;
          range = { start: output.length, end: output.length, normalized: normalizeSearchText(categoryPath) };
          ranges.push(range);
        }
        range.end++;
        if (book.bookUid) output.byUid.set(book.bookUid, book);
        characters += categoryPath.length + range.normalized.length + book.title.length + String(book.bookId || '').length;
        if (output.length >= LIBRARY_PATH_MAX_BOOKS || characters > LIBRARY_PATH_MAX_CHARACTERS) {
          // Some older hosts ignore includeBooks=false. Keep the useful
          // prefix and let matching unloaded folders be fetched on demand.
          range.end--;
          if (!options.directory) throw new Error('Library path cache budget exceeded');
          if (path) folders.push({ path, normalized: normalizeSearchText(path) });
          break;
        }
        output.push(book);
        if (options.limit && output.length >= options.limit) return output;
        if (++visited % 512 === 0) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          if (!isCurrent()) return [];
        }
      }
      const children = Array.isArray(current.categories) ? current.categories : [];
      for (let i = children.length - 1; i >= 0; i -= 1) stack.push({ node: children[i], parentPath: path });
    }
    return output;
  }

  function getLibraryTreeBooks() {
    if (libraryTreeCache && Date.now() < libraryTreeExpiresAt) return Promise.resolve(libraryTreeCache);
    if (libraryTreePromise) return libraryTreePromise;
    if (libraryTreeUnavailable && Date.now() < libraryTreeRetryAfter) return Promise.resolve([]);
    if (!runtimeBackgroundActive()) return Promise.resolve([]);
    // A five-minute cache is shared by title, path and scope lookups. Focus is
    // not evidence that the library changed. Expiry also versions metadata.
    if (libraryTreeCache) invalidateLibraryCaches();
    const sequence = ++libraryTreeSequence;
    const generation = runtimeGeneration;
    const current = () => sequence === libraryTreeSequence && generation === runtimeGeneration && runtimeBackgroundActive();
    const request = (async () => {
      const response = await window.Otzaria.call('library.getTree', { includeBooks: false });
      if (!current()) return [];
      const tree = unwrapHostResponse(response);
      if (!tree || typeof tree !== 'object') throw new Error('Library tree response is unavailable');
      const books = await flattenLibraryTree(tree, '', current, { directory: true });
      books.branches = new Map();
      if (current()) {
        libraryTreeCache = books;
        libraryTreeExpiresAt = Date.now() + LIBRARY_CACHE_TTL_MS;
        libraryTreeUnavailable = false;
      }
      return current() ? books : [];
    })().catch((error) => {
      if (current()) {
        libraryTreeUnavailable = true;
        libraryTreeRetryAfter = Date.now() + 30000;
        console.warn('[book-home] Library path search is unavailable', error);
      }
      return [];
    });
    libraryTreePromise = request;
    void request.finally(() => {
      if (libraryTreePromise === request) libraryTreePromise = null;
    }).catch(() => {});
    return request;
  }

  // Complete only missing fields. One lookup can serve multiple references
  // to the same book without ever sharing their positions or click targets.
  async function enrichCategoryPathsBulk(books, isCurrent = () => runtimeBackgroundActive()) {
    if (!isCurrent()) return books;
    const version = libraryTreeSequence;
    const tree = Date.now() < libraryTreeExpiresAt ? libraryTreeCache : null;
    const out = books.slice();
    const indexes = [];
    books.forEach((book, i) => {
      if (book.categoryPath && book.type) return;
      const key = metadataCacheKey(book);
      const cached = libraryMetadataCache.get(key);
      const fromTree = book.bookUid && tree?.byUid?.get(book.bookUid);
      if (fromTree && matchesBookIdentity(book, fromTree)) out[i] = mergeBookMetadata(book, fromTree);
      if (cached && Date.now() < cached.expiresAt) out[i] = mergeBookMetadata(out[i], cached.value);
      if (!out[i].categoryPath || !out[i].type) indexes.push(i);
    });
    if (!indexes.length) return out;
    const current = () => version === libraryTreeSequence && isCurrent();
    const records = await resolveBookBatches(indexes.map(i => out[i]), current);
    if (!current()) return books;
    indexes.forEach((i, j) => {
      if (!records[j]) return;
      const metadata = compactBookMetadata(records[j]);
      cacheBookMetadata(metadataCacheKey(books[i]), metadata);
      out[i] = mergeBookMetadata(out[i], metadata);
    });
    return out;
  }

  async function findPathBooks(query, regularBooks, isCurrent = () => runtimeBackgroundActive(), metrics = null) {
    if (!isCurrent()) return [];
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) return [];
    const treeBooks = await getLibraryTreeBooks();
    if (!isCurrent()) return [];
    const seen = new Set(regularBooks.map(treeBookKey));
    const limited = [];
    let steps = 0;
    for (const range of treeBooks.pathRanges || []) {
      if (++steps % 2048 === 0) {
        await new Promise(resolve => setTimeout(resolve, 0));
        if (!isCurrent()) return [];
      }
      if (metrics) metrics.comparisons++;
      if (!range.normalized.includes(normalizedQuery)) continue;
      for (let i = range.start; i < range.end; i++) {
        if (++steps % 2048 === 0) {
          await new Promise(resolve => setTimeout(resolve, 0));
          if (!isCurrent()) return [];
        }
        const book = treeBooks[i];
        const key = treeBookKey(book);
        if (seen.has(key)) continue;
        seen.add(key);
        limited.push({ ...book, _pathSearchMatch: true });
        if (limited.length >= Math.max(20, SEARCH_LIMIT)) return limited;
      }
    }
    // A title miss should only cost a directory lookup. Fetch a matching
    // subtree once, in tree order, and cache just its first unique results.
    if (treeBooks.folders?.length && treeBooks.branches) {
      const version = libraryTreeSequence;
      const current = () => isCurrent() && version === libraryTreeSequence;
      const limit = Math.max(20, SEARCH_LIMIT);
      let covered = '';
      for (const folder of treeBooks.folders) {
        if (++steps % 2048 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        if (!current()) return [];
        if (!folder.normalized.includes(normalizedQuery) || (covered && folder.path.startsWith(covered))) continue;
        covered = folder.path.replace(/\/$/, '') + '/';
        let branch = treeBooks.branches.get(folder.path);
        const sample = limit + regularBooks.length;
        if (!branch || (branch.length === branch.capacity && branch.length < sample)) {
          try {
            const raw = unwrapHostResponse(await window.Otzaria.call('library.getTree', { path: folder.path, includeBooks: true }));
            if (!current()) return [];
            if (!raw || typeof raw !== 'object') throw new Error('Missing library subtree');
            branch = await flattenLibraryTree(raw, folder.path, current, { limit: sample, seen: new Set() });
            if (!current()) return [];
            branch.capacity = sample;
            if (treeBooks.branches.size >= 32) treeBooks.branches.delete(treeBooks.branches.keys().next().value);
            treeBooks.branches.set(folder.path, branch);
            libraryTreeUnavailable = false;
          } catch (error) {
            if (current()) {
              libraryTreeUnavailable = true;
              console.warn('[book-home] Library folder unavailable', error);
            }
            return current() ? limited : [];
          }
        }
        for (const book of branch) {
          const key = treeBookKey(book);
          if (seen.has(key)) continue;
          seen.add(key);
          limited.push({ ...book, _pathSearchMatch: true });
          if (limited.length >= limit) return limited;
        }
      }
    }
    return limited;
  }

  function numericBookId(value) {
    if (Number.isInteger(value) && value >= 0) return value;
    if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
      const parsed = Number(value);
      return Number.isSafeInteger(parsed) ? parsed : null;
    }
    return null;
  }

  function metadataIdentity(book) {
    const id = numericBookId(book.id);
    const uid = String(book.bookUid || '').trim();
    return uid ? { bookUid: uid }
      : book.external ? { external: book.external }
      : id !== null ? { id, ...(book.type ? { type: book.type } : {}), ...(book.source ? { source: book.source } : {}) }
      : { bookId: book.bookId, ...(book.type ? { type: book.type } : {}), ...(book.source ? { source: book.source } : {}) };
  }

  function metadataCacheKey(book) {
    const identity = metadataIdentity(book);
    return JSON.stringify([libraryTreeSequence, identity, book.type, book.source,
      identity.bookId ? finderBookFolderKey(book) : '']);
  }

  function compactBookMetadata(raw) {
    const result = {};
    for (const key of ['id', 'bookUid', 'bookId', 'title', 'type', 'source', 'categoryPath',
      'path', 'bookPath', 'author', 'authors', 'isPdf', 'isUserBook', 'external']) {
      if (raw[key] !== undefined) result[key] = raw[key];
    }
    return result;
  }

  function mergeBookMetadata(book, metadata) {
    // Resolver location/reference and caller state always belong to the row.
    // Metadata fills missing fields without turning a reference into page 1.
    const result = { ...book };
    for (const [key, value] of Object.entries(metadata || {})) {
      if (result[key] == null || result[key] === '') result[key] = value;
    }
    return result;
  }

  function cacheBookMetadata(key, value) {
    const bytes = JSON.stringify(value).length * 2;
    if (bytes > METADATA_CACHE_MAX_BYTES) return;
    const previous = libraryMetadataCache.get(key);
    if (previous) libraryMetadataBytes -= previous.bytes;
    libraryMetadataCache.delete(key);
    libraryMetadataCache.set(key, { value, bytes, expiresAt: Date.now() + LIBRARY_CACHE_TTL_MS });
    libraryMetadataBytes += bytes;
    while (libraryMetadataCache.size > METADATA_CACHE_LIMIT || libraryMetadataBytes > METADATA_CACHE_MAX_BYTES) {
      const oldest = libraryMetadataCache.keys().next().value;
      libraryMetadataBytes -= libraryMetadataCache.get(oldest).bytes;
      libraryMetadataCache.delete(oldest);
    }
  }

  function pumpBookMetadataQueue() {
    while (runtimeBackgroundActive() && libraryMetadataActive < METADATA_MAX_CONCURRENT && libraryMetadataQueue.length) {
      const entry = libraryMetadataQueue.shift();
      if (entry.generation !== runtimeGeneration || !entry.consumers.some((current) => current())) {
        entry.resolve(null);
        continue;
      }
      libraryMetadataActive += 1;
      void (async () => {
        try {
          const response = unwrapHostResponse(await window.Otzaria.call('library.getBookMetadata', entry.identity));
          const metadata = response && typeof response === 'object' &&
            (!entry.identity.bookUid || response.bookUid === entry.identity.bookUid) &&
            (entry.identity.id == null || response.id == null || entry.identity.id === response.id) &&
            (!entry.identity.source || response.source === entry.identity.source) &&
            (!entry.identity.type || response.type === entry.identity.type) ? compactBookMetadata(response) : null;
          if (metadata && entry.generation === runtimeGeneration && entry.libraryVersion === libraryTreeSequence) cacheBookMetadata(entry.key, metadata);
          entry.resolve(metadata);
        } catch (error) {
          entry.resolve(null); // Transient failures are never cached.
          if (entry.generation === runtimeGeneration) console.debug('[book-home] Metadata lookup failed', error);
        } finally {
          libraryMetadataActive -= 1;
          pumpBookMetadataQueue();
        }
      })();
    }
  }

  async function enrichBookMetadata(book, options = {}) {
    const isCurrent = typeof options?.isCurrent === 'function' ? options.isCurrent : () => runtimeBackgroundActive();
    const fields = Array.isArray(options?.fields) ? options.fields : ['type', 'categoryPath', 'authors'];
    if (!book || !isCurrent() || fields.every((key) => book[key] != null && book[key] !== '')) return book;
    const identity = metadataIdentity(book);
    const key = metadataCacheKey(book);
    const cached = libraryMetadataCache.get(key);
    if (cached && Date.now() < cached.expiresAt) {
      libraryMetadataCache.delete(key);
      libraryMetadataCache.set(key, cached);
      return mergeBookMetadata(book, cached.value);
    }
    if (cached) {
      libraryMetadataCache.delete(key);
      libraryMetadataBytes -= cached.bytes;
    }
    let entry = libraryMetadataPending.get(key);
    if (entry?.generation !== runtimeGeneration) entry = null;
    if (!entry) {
      if (libraryMetadataQueue.length >= METADATA_QUEUE_LIMIT) return book;
      entry = { key, identity, generation: runtimeGeneration, libraryVersion: libraryTreeSequence, consumers: [] };
      entry.promise = new Promise((resolve) => { entry.resolve = resolve; });
      libraryMetadataPending.set(key, entry);
      libraryMetadataQueue.push(entry);
      void entry.promise.finally(() => {
        if (libraryMetadataPending.get(key) === entry) libraryMetadataPending.delete(key);
      });
    }
    // A request shared with another still-live UI should not be cancelled just
    // because the first consumer typed another query.
    if (entry.consumers.length < 64) entry.consumers.push(isCurrent);
    pumpBookMetadataQueue();
    const metadata = await entry.promise;
    return isCurrent() ? mergeBookMetadata(book, metadata) : book;
  }

  async function enrichVisibleBooks(books, isCurrent, fields = ['type', 'categoryPath']) {
    const output = books.slice();
    let cursor = 0;
    await Promise.all(Array.from({ length: Math.min(METADATA_MAX_CONCURRENT, books.length) }, async () => {
      while (cursor < books.length && isCurrent()) {
        const index = cursor++;
        output[index] = await enrichBookMetadata(books[index], { isCurrent, fields });
      }
    }));
    return output;
  }

  async function activateExistingBookTab(book, targetIndex = null) {
    try {
      const response = await window.Otzaria.call('reader.getCurrentState', {});
      const state = unwrapHostResponse(response);
      const tabs = Array.isArray(state?.openTabs) ? state.openTabs : [];
      const tabIndex = tabs.findIndex((tab) => {
        const normalized = sanitizeCardBook(tab);
        if (!normalized || !sameCardBook(book, normalized)) return false;
        if (targetIndex === null) return true;
        return Math.max(0, Math.trunc(Number(normalized.index) || 0)) ===
          Math.max(0, Math.trunc(Number(targetIndex) || 0));
      });
      if (tabIndex < 0) return false;
      const activated = await window.Otzaria.call('reader.activateTab', { index: tabIndex });
      return unwrapHostResponse(activated) === true;
    } catch (error) {
      console.warn('[home-page] Existing reader tab activation failed', error);
      return false;
    }
  }

  async function openBook(book, button = null) {
    if (!book || openingBookId !== null || activeCardOpenIds.size) return;

    const identityId = numericBookId(book.id);
    const identity = {
      ...(identityId !== null ? { id: identityId } : {}),
      ...(book.bookUid ? { bookUid: String(book.bookUid) } : {}),
      ...(identityId === null && !book.bookUid && book.bookId
        ? { bookId: String(book.bookId) }
        : {}),
      ...(book.external ? { external: book.external } : {}),
      ...(book.type ? { type: book.type } : {}),
      ...(book.source ? { source: book.source } : {})
    };

    if (
      identity.id == null &&
      !identity.bookUid &&
      !identity.bookId &&
      !identity.external
    ) {
      setStatus('לא ניתן לפתוח את הספר.', true);
      return;
    }

    const key = String(
      identity.bookUid ||
      identity.id ||
      identity.bookId ||
      book.title ||
      ''
    );
    searchSequence += 1;
    openingBookId = key;
    if (button) button.disabled = true;
    setStatus(`פותח את „${book.title}”…`);

    try {
      let response;
      const requestedRef = String(book.requestedRef || '').trim();
      const requestedReference = String(book.requestedReference || '').trim();

      if (!requestedRef && !requestedReference && await activateExistingBookTab(book, Math.max(0, Math.trunc(Number(book.index) || 0)))) {
        response = { success: true, data: true };
      } else if (requestedRef || requestedReference) {
        // `library.resolveRef` already uses Otzaria's native find_ref engine and
        // gives us the exact destination index. When this result came from that
        // resolver, open the resolved index directly instead of resolving the
        // reference a second time through `reader.openBookAtRef`. The latter can
        // legitimately fall back to in-book reference/text search; for queries
        // such as "מסכת דף ה'" that fallback can land on the book's first page
        // and search the citation instead of opening the resolved daf.
        const resolvedIndex = Number(book.index);
        if (book._resolvedReference && Number.isFinite(resolvedIndex) && resolvedIndex >= 0) {
          response = await window.Otzaria.call('reader.openBook', {
            ...identity,
            index: Math.trunc(resolvedIndex),
            navigateToPositionIfReused: true
          });
        } else {
          response = await window.Otzaria.call('reader.openBookAtRef', {
            ...identity,
            ref: requestedReference || requestedRef,
            highlight: false
          });
        }
      } else {
        response = await window.Otzaria.call('reader.openBook', {
          ...identity,
          index: Math.max(0, Math.trunc(Number(book.index) || 0)),
          navigateToPositionIfReused: true
        });
      }

      if (unwrapHostResponse(response) !== true) {
        throw new Error('reader.openBook returned false');
      }

      // After a successful open from the book finder, reset the finder UI.
      // This does not touch any persisted history.
      input.value = '';
      clearResults();
      setStatus('');
      await closeHomeAfterNavigation();
    } catch (error) {
      setStatus('לא ניתן לפתוח את הספר.', true);
      console.error('[home-page] Search result could not be opened', {
        book,
        error
      });
    } finally {
      openingBookId = null;
      if (button) button.disabled = false;
    }
  }

  function createResultItem() {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'result-button';
    button.setAttribute('role', 'option');
    const select = event => {
      event.preventDefault();
      if (!button.disabled && item.isConnected) void openBook(item.finderBook, button);
    };
    button.addEventListener('mousedown', select);
    button.addEventListener('click', select);
    const title = document.createElement('span');
    const details = document.createElement('span');
    title.className = 'result-title';
    details.className = 'result-details';
    button.append(title, details);
    item.append(button);
    return item;
  }

  function updateFinderItem(item, book, index) {
    const button = item.firstElementChild;
    const [title, details] = button.children;
    item.finderBook = book;
    const active = index === activeResultIndex;
    const id = 'book-result-' + index;
    if (button.id !== id) button.id = id;
    if (button.getAttribute('aria-selected') !== String(active)) {
      button.setAttribute('aria-selected', String(active));
      button.classList.toggle('active', active);
    }
    const bookId = String(book.bookId ?? book.id);
    if (button.dataset.bookId !== bookId) button.dataset.bookId = bookId;
    const label = String(book.title || 'ספר').trim();
    const ref = book._resolvedReference ? String(book.reference || '').trim() : '';
    const text = ref && !normalizeSearchText(label).includes(normalizeSearchText(ref)) ? label + ' · ' + ref : label;
    const detail = bookResultDetails(book);
    if (title.textContent !== text) title.textContent = text;
    if (item.finderDetail !== detail) {
      details.textContent = details.dataset.tooltip = detail;
      item.finderDetail = detail;
    }
  }

  function bookTypeLabel(type) {
    return ({
      text: 'ספר טקסט',
      pdf: 'PDF',
      epub: 'EPUB',
      docx: 'DOCX',
      external: 'ספר חיצוני'
    })[type] || 'ספר';
  }

  function bookResultDetails(book) {
    const path = String(book.categoryPath || book.bookPath || book.path || '').trim();
    const reference = String(book.reference || book.requestedRef || '').trim();
    const source = book._pathSearchMatch ? ' · התאמת נתיב' : '';

    if (book._resolvedReference) {
      // The exact reference is already part of the main result title.
      // Keep the existing secondary metadata line without a separate
      // "ייפתח ב" label or a duplicate location description.
      return bookTypeLabel(book.isPdf ? 'pdf' : book.type) +
        (path ? ` · ${path}` : '');
    }

    const requestedTarget = String(book.requestedRef || '').trim();
    return bookTypeLabel(book.isPdf ? 'pdf' : book.type) +
      (requestedTarget ? ` · יעד מבוקש: ${requestedTarget}` : '') +
      (reference && reference !== requestedTarget ? ` · ${reference}` : '') +
      (path ? ` · ${path}` : '') +
      source;
  }

  const ENGLISH_TO_HEBREW_KEYBOARD = Object.freeze({
    q: '/', w: "'", e: 'ק', r: 'ר', t: 'א', y: 'ט', u: 'ו', i: 'ן', o: 'ם', p: 'פ',
    a: 'ש', s: 'ד', d: 'ג', f: 'כ', g: 'ע', h: 'י', j: 'ח', k: 'ל', l: 'ך',
    z: 'ז', x: 'ס', c: 'ב', v: 'ה', b: 'נ', n: 'מ', m: 'צ',
    ',': 'ת', '.': 'ץ'
  });

  function englishKeyboardToHebrew(value) {
    const source = String(value || '');
    if (!/[A-Za-z]/.test(source) || /[\u0590-\u05FF]/u.test(source)) return null;
    let converted = '';
    let mapped = 0;
    for (const char of source) {
      const mappedChar = ENGLISH_TO_HEBREW_KEYBOARD[char.toLowerCase()];
      if (mappedChar) { converted += mappedChar; mapped += 1; }
      else converted += char;
    }
    return mapped >= 2 && /[\u0590-\u05FF]{2}/u.test(converted) ? converted : null;
  }

  function parseReferenceQuery(query) {
    const marker = /(?:^|\s)(פרק|פסוק|סימן|סעיף|הלכה|דף|עמוד|שער|משנה)\s+/u.exec(query);
    if (marker && marker.index > 0) {
      const bookQuery = query.slice(0, marker.index).trim();
      const ref = query.slice(marker.index).trim();
      return bookQuery && ref ? { bookQuery, ref, explicit: true } : null;
    }

    const parts = query.trim().split(/\s+/u);
    if (parts.length < 2) return null;
    const looksLikeShortRef = (part) =>
      /^\d{1,4}$/u.test(part) ||
      /^[א-ת]{1,3}(?:['׳״"])?(?:[:.,-][א-ת\d]{1,3}(?:['׳״"])?)?$/u.test(part);
    const looksLikeAdditionalRefPart = (part) =>
      /^\d{1,4}$/u.test(part) ||
      /^[א-ת]{1,2}(?:['׳״"])?$/u.test(part) ||
      /^[א-ת]{1,3}['׳״"]$/u.test(part);
    let refStart = parts.length - 1;
    if (!looksLikeShortRef(parts[refStart])) return null;
    while (refStart > 1 && looksLikeAdditionalRefPart(parts[refStart - 1])) refStart -= 1;
    const bookQuery = parts.slice(0, refStart).join(' ');
    const ref = parts.slice(refStart).join(' ');
    return { bookQuery, ref, explicit: false };
  }

  function referenceLocationKey(book) {
    const uid = String(book?.bookUid || '').trim();
    const id = numericBookId(book?.id);
    const source = String(book?.source || '').trim();
    const type = String(book?.type || '').trim();
    const bookId = String(book?.bookId || book?.title || '').trim();
    const index = Number.isFinite(Number(book?.index)) ? Math.trunc(Number(book.index)) : null;
    const identity = uid ? `uid:${uid}` :
      id !== null ? `id:${source || '*'}:${type || '*'}:${id}` :
      book?.external?.provider && book.external.id != null
        ? `external:${String(book.external.provider)}:${String(book.external.id)}` :
      `book:${source || '*'}:${type || '*'}:${bookId}|folder:${finderBookFolderKey(book)}`;
    return `${identity}|index:${index == null ? '*' : index}`;
  }

  function dedupeFinderResults(books) {
    const seenLocations = new Set();
    return (Array.isArray(books) ? books : []).filter((book) => {
      // Deduplicate only identical destinations. The same book at a different
      // page/line is a distinct result and must remain visible, even when one
      // result came from title search and another from reference resolution.
      const locationKey = referenceLocationKey(book);
      if (seenLocations.has(locationKey)) return false;
      seenLocations.add(locationKey);
      return true;
    });
  }

  function ensureReferenceFinderSettings() {
    if (!referenceFinderSettingsPromise) referenceFinderSettingsPromise = loadReferenceFinderSettings();
    return referenceFinderSettingsPromise;
  }

  async function loadReferenceFinderSettings() {
    const revision = referenceFinderSettingsRevision;
    try {
      const stored = unwrapHostResponse(await window.Otzaria.call('storage.get', {
        key: 'book-home.reference-finder.include-personal-books'
      }));
      if (revision === referenceFinderSettingsRevision && typeof stored === 'boolean') includePersonalReferenceBooks = stored;
    } catch (error) {
      console.debug('[book-home] Reference finder settings unavailable; defaults are used', error);
    }
    if (referencePersonalBooksToggle) {
      referencePersonalBooksToggle.checked = includePersonalReferenceBooks;
    }
  }

  async function saveReferenceFinderSettings() {
    try {
      await window.Otzaria.call('storage.set', {
        key: 'book-home.reference-finder.include-personal-books',
        value: includePersonalReferenceBooks
      });
    } catch (error) {
      console.warn('[book-home] Reference finder setting could not be saved', error);
    }
  }

  async function finderHostCall(method, params, isCurrent) {
    for (let attempt = 0; attempt < 2 && isCurrent(); attempt += 1) {
      try { return unwrapHostResponse(await window.Otzaria.call(method, params)); }
      catch (error) {
        const details = hostErrorDetails(error);
        if (!isCurrent()) return [];
        if (attempt || !(details.retryable || ['error.rate_limited', 'error.timeout'].includes(details.code))) throw error;
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
    }
    return [];
  }

  async function findReferenceBooks(query, isCurrent = () => runtimeBackgroundActive()) {
    await ensureReferenceFinderSettings();
    if (!isCurrent()) return [];
    const normalized = String(query || '').trim();
    if (normalized.length < 2) return [];
    try {
      const data = await finderHostCall('library.resolveRef', {
        ref: normalized,
        // The native find-ref engine caps its ranked result set at 100.
        // Ask for the complete native window instead of silently truncating at 10.
        limit: 100
      }, isCurrent);
      if (!isCurrent()) return [];
      return (Array.isArray(data) ? data : [])
        .filter((hit) => includePersonalReferenceBooks || hit?.isUserBook !== true)
        .map((hit) => ({
        ...hit,
        title: String(hit.title || hit.bookId || 'ספר'),
        // Keep the resolver's canonical destination separate from the user's
        // original query. `index` is the exact open position returned by the
        // same native find-ref engine used by Otzaria's own dialog.
        index: hit.index != null && Number.isFinite(Number(hit.index))
          ? Math.max(0, Math.trunc(Number(hit.index)))
          : hit.index,
        reference: String(hit.reference || '').trim(),
        bookPath: String(hit.bookPath || '').trim(),
        isSourceLine: typeof hit.isSourceLine === 'boolean' ? hit.isSourceLine : null,
        requestedRef: String(hit.reference || normalized),
        requestedReference: normalized,
        _resolvedReference: true
      }));
    } catch (error) {
      if (!isCurrent()) return [];
      const details = hostErrorDetails(error);
      if (details.code !== 'error.unknown_method' && details.code !== 'error.unavailable') throw error;
      // Defensive compatibility fallback for hosts that do not expose
      // resolveRef despite the declared minimum version.
      const parsed = parseReferenceQuery(normalized);
      if (!parsed) return [];
      const data = await finderHostCall('library.findBooks', {
        query: parsed.bookQuery,
        limit: 6
      }, isCurrent);
      const books = normalizeBooks(data);
      return (await enrichVisibleBooks(books, isCurrent)).map((book) => ({
        ...book,
        requestedRef: parsed.ref,
        requestedReference: normalized
      }));
    }
  }

  function renderResults(books) {
    const previous = new Map(Array.from(results.children, node => [finderResultKey(node.finderBook), node]));
    const scroll = results.scrollTop;
    currentBooks = books;
    books.forEach((book, i) => {
      const key = finderResultKey(book);
      const item = previous.get(key) || createResultItem();
      previous.delete(key);
      updateFinderItem(item, book, i);
      if (results.children[i] !== item) results.insertBefore(item, results.children[i] || null);
    });
    for (const node of previous.values()) node.remove();
    results.scrollTop = scroll;
    results.classList.toggle('hidden', books.length === 0);
    input.setAttribute('aria-expanded', String(books.length > 0));
    if (activeResultIndex >= 0 && books[activeResultIndex]) {
      const activeId = `book-result-${activeResultIndex}`;
      input.setAttribute('aria-activedescendant', activeId);

    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function finderResultKey(book) {
    return book._finderKey || `${treeBookKey(book)}|${Number(book.index) || 0}|${book.requestedReference || ''}`;
  }

  let finderFrame = 0;
  function publishFinderResults(books, flush = false) {
    if (typeof requestAnimationFrame === 'function' && !flush) {
      if (finderFrame) cancelAnimationFrame(finderFrame);
      finderFrame = 0;
      if (currentBooks.length && books.length) {
        const sequence = searchSequence, generation = runtimeGeneration;
        finderFrame = requestAnimationFrame(() => {
          finderFrame = 0;
          if (sequence === searchSequence && generation === runtimeGeneration && runtimeBackgroundActive()) {
            publishFinderResults(books, true);
          }
        });
        return;
      }
    }
    const selected = currentBooks[activeResultIndex];
    const selectedKey = selected && finderResultKey(selected);
    const prepared = books.map((book) => ({ ...book, _finderKey: finderResultKey(book) }));
    let next = prepared;
    if (selectedKey) {
      // Once navigation starts, keep visible positions stable. Newly resolved
      // references are still available, without moving Enter to another book.
      const byKey = new Map(prepared.map((book) => [finderResultKey(book), book]));
      next = currentBooks.map((book) => byKey.get(finderResultKey(book)) || book);
      const existing = new Set(next.map(finderResultKey));
      next.push(...prepared.filter((book) => !existing.has(finderResultKey(book))));
    }
    activeResultIndex = selectedKey ? next.findIndex((book) => finderResultKey(book) === selectedKey) : -1;
    renderResults(next);
  }

  function selectFinderResult(index) {
    const previous = document.getElementById(`book-result-${activeResultIndex}`);
    const nextIndex = Math.max(0, Math.min(currentBooks.length - 1, index));
    const next = document.getElementById(`book-result-${nextIndex}`);
    if (!next || next.disabled) return;
    if (previous !== next) {
      previous?.setAttribute('aria-selected', 'false');
      previous?.classList.remove('active');
      next.setAttribute('aria-selected', 'true');
      next.classList.add('active');
    }
    activeResultIndex = nextIndex;
    input.setAttribute('aria-activedescendant', next.id);
    next.scrollIntoView({ block: 'nearest' });
  }

  async function searchBooks(rawQuery) {
    const query = String(rawQuery || '').trim();
    const currentSequence = ++searchSequence;
    const generation = runtimeGeneration;
    const current = () => currentSequence === searchSequence && generation === runtimeGeneration && runtimeBackgroundActive();
    if (query.length < MIN_QUERY_LENGTH) {
      clearResults();
      setStatus('');
      return;
    }
    activeResultIndex = -1;
    setStatus('מחפש…');
    let regularBooks = [];
    let referenceBooks = [];
    let titleResults = [];
    let pathResults = [];
    let correction = null;
    const publishPrimary = () => {
      if (!current()) return;
      // Native title results always lead. Reference results are appended,
      // and only exact duplicate destinations are removed.
      titleResults = dedupeFinderResults([...regularBooks, ...referenceBooks]).map((book) => ({ ...book, _finderKey: finderResultKey(book) }));
      if (titleResults.length) publishFinderResults(titleResults);
    };
    try {
      // A slow reference resolver, metadata call or whole-library tree does
      // not hold back book identities that have already arrived.
      await Promise.all([
        (query.length >= NATIVE_TITLE_MIN_QUERY_LENGTH
          ? finderHostCall('library.findBooks', { query, limit: NATIVE_TITLE_SEARCH_LIMIT }, current)
          : Promise.resolve([])).then((response) => {
          if (!current()) return;
          regularBooks = normalizeBooks(response);
          publishPrimary();
        }),
        findReferenceBooks(query, current).then((books) => {
          if (!current()) return;
          referenceBooks = books;
          publishPrimary();
        }).catch((error) => {
          if (current()) console.warn('[book-home] Reference lookup failed; using title results', error);
        })
      ]);
      if (!current()) return;
      // Run independent secondary work together. Each stage publishes only in
      // this query's context; expensive enrichment is limited to visible rows.
      const pathPromise = findPathBooks(query, titleResults, current).then((books) => {
        if (!current()) return;
        pathResults = books;
        publishFinderResults(dedupeFinderResults([...titleResults, ...pathResults]));
      });
      const metadataPromise = enrichCategoryPathsBulk(titleResults, current).then(books =>
        current() ? enrichVisibleBooks(books, current) : books).then((books) => {
        if (!current()) return;
        titleResults = books;
        publishFinderResults(dedupeFinderResults([...titleResults, ...pathResults]));
      });
      await Promise.all([pathPromise, metadataPromise]);
      if (!current()) return;
      let combined = dedupeFinderResults([...titleResults, ...pathResults]);
      // Keyboard correction starts only after both original title/reference and
      // path searches are known to be empty, and not when path lookup failed.
      const corrected = !combined.length && !libraryTreeUnavailable && query.length >= NATIVE_TITLE_MIN_QUERY_LENGTH ? englishKeyboardToHebrew(query) : null;
      if (corrected && corrected !== query) {
        const response = await finderHostCall('library.findBooks', { query: corrected, limit: NATIVE_TITLE_SEARCH_LIMIT }, current);
        if (!current()) return;
        const correctedBooks = normalizeBooks(response);
        if (correctedBooks.length) publishFinderResults(correctedBooks);
        const correctedPaths = await findPathBooks(corrected, correctedBooks, current);
        if (!current()) return;
        combined = dedupeFinderResults([...correctedBooks, ...correctedPaths]);
        combined = await enrichVisibleBooks(await enrichCategoryPathsBulk(combined, current), current);
        if (!current()) return;
        correction = corrected;
      }
      if (!current()) return;
      publishFinderResults(combined);
      if (libraryTreeUnavailable) setStatus('חיפוש הנתיבים אינו זמין כרגע; מוצגות תוצאות לפי שם ומראה מקום.');
      else if (combined.length && correction) setStatus(`לא נמצאו תוצאות לפי ההקלדה המקורית; נמצאו תוצאות לפי „${correction}”.`);
      else if (combined.length) setStatus(pathResults.length ? `נמצאו ${titleResults.length} לפי שם ו-${pathResults.length} לפי נתיב.` : '');
      else setStatus('לא נמצאו ספרים בשם או בנתיב זה');
    } catch (error) {
      if (!current()) return;
      if (!currentBooks.length) clearResults();
      setStatus('לא ניתן להשלים את החיפוש כעת. נסה שוב.', true);
      console.error('[book-home] Search failed', error);
    }
  }

  function queueSearch() {
    clearTimeout(debounceTimer);
    // Invalidate before the debounce: old async stages cannot repaint the new
    // input's list or supply an outdated Enter target during the delay.
    clearResults();
    setStatus('');
    if (input.value.trim().length < MIN_QUERY_LENGTH) return;
    debounceTimer = setTimeout(() => {
      if (runtimeBackgroundActive()) void searchBooks(input.value);
    }, SEARCH_DELAY_MS);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearTimeout(debounceTimer);
    searchBooks(input.value);
  });

  contentSearchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    contentSearchClearButton.classList.toggle('hidden', !contentSearchInput.value);
    closeContentSearchHistory();
    void submitHomeContentSearch();
  });

  contentNativeSearchButton.addEventListener('click', () => {
    void openNativeContentSearch();
  });

  referencePersonalBooksToggle.addEventListener('change', () => {
    referenceFinderSettingsRevision += 1;
    includePersonalReferenceBooks = referencePersonalBooksToggle.checked;
    void saveReferenceFinderSettings();
    if (input.value.trim().length >= MIN_QUERY_LENGTH) void searchBooks(input.value);
  });

  contentSearchInput.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.key === 'F4' && !event.altKey && contentSearchOperation?.pageResults.length) {
      event.preventDefault();
      previewSearchResult(Math.max(activeContentResultIndex, 0));
      return;
    }
    if (event.altKey) return;
    if (event.key === 'Escape' && contentSearchResults.getAttribute('aria-busy') === 'true') {
      event.preventDefault();
      stopContentSearch();
      return;
    }
    if (event.ctrlKey && contentSearchOperation?.pageComplete && (event.key === 'PageDown' || event.key === 'PageUp')) {
      event.preventDefault();
      void navigateContentSearchPage(event.key === 'PageDown' ? 1 : -1);
      return;
    }
    const navigation = handleComboboxNavigation(
      event,
      contentSearchInput,
      contentSearchResults,
      activeContentResultIndex,
      'content-result-option'
    );
    activeContentResultIndex = navigation.index;
    if (navigation.handled) return;

    // When advanced settings are already open, ArrowDown from the query returns
    // to the selected search-mode button without closing or rebuilding the panel.
    if (event.key === 'ArrowDown' && !contentSettingsPanel.classList.contains('hidden')) {
      const modeButton = contentSettingsSelectedModeButton();
      if (modeButton) {
        event.preventDefault();
        focusContentSettingsTarget(modeButton);
        return;
      }
    }

    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    contentSearchForm.requestSubmit?.();
    if (typeof contentSearchForm.requestSubmit !== 'function') {
      contentSearchClearButton.classList.toggle('hidden', !contentSearchInput.value);
      closeContentSearchHistory();
      void submitHomeContentSearch();
    }
  });

  contentSearchInput.addEventListener('focus', () => { void ensureContentSearchReady(); }, { once: true });

  contentSearchInput.addEventListener('input', () => {
    void cancelActiveContentSearch();
    contentSearchOperation = null;
    contentSearchBasePayload = null;
    contentHighlightPlans.clear();
    contentSearchResults.replaceChildren();
    contentSearchResults.classList.add('hidden');
    contentSearchResultKeys.clear();
    resetContentSearchMeta();
    contentSearchStatus.textContent = '';
    contentSearchClearButton.classList.toggle('hidden', !contentSearchInput.value);
    if (selectedContentMode === 'advanced') {
      updateContentSettingsAvailability();
    }
    activeContentResultIndex = syncComboboxActiveOption(
      contentSearchInput,
      contentSearchResults,
      -1,
      'content-result-option'
    );
  });

  contentSearchClearButton.addEventListener('click', clearContentSearch);

  contentSearchHistoryButton.addEventListener('click', async () => {
    await ensureContentSearchHistoryReady();
    if (!contentSearchHistory.length) return;
    const willOpen = contentSearchHistoryPanel.classList.contains('hidden');
    contentSearchHistoryPanel.classList.toggle('hidden', !willOpen);
    contentSearchHistoryButton.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      contentSettingsPanel.classList.add('hidden');
      contentSettingsButton.setAttribute('aria-expanded', 'false');
    }
  });

  contentSettingsButton.addEventListener('click', async (event) => {
    const willOpen = contentSettingsPanel.classList.contains('hidden');
    contentSettingsPanel.classList.toggle('hidden', !willOpen);
    contentSettingsButton.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      closeContentSearchHistory();
      await ensureContentSearchReady();
      if (contentSettingsPanel.classList.contains('hidden')) return;
      updateContentSettingsAvailability(contentOptionsByMode[selectedContentMode] || {});
      // Keyboard-generated clicks have detail === 0. Move focus into the
      // panel instead of leaving it stranded on the settings icon.
      if (event.detail === 0) {
        const modeButton = contentSettingsSelectedModeButton();
        if (modeButton) queueMicrotask(() => focusContentSettingsTarget(modeButton));
      }
    }
  });

  contentScopeButton.addEventListener('click', async () => {
    const open = contentScopeMenu.classList.contains('hidden');
    contentScopeMenu.classList.toggle('hidden', !open);
    contentScopeButton.setAttribute('aria-expanded', String(open));
    if (open) {
      await ensureContentSearchReady();
      if (!contentScopeMenu.classList.contains('hidden')) contentScopeSearch.focus();
    } else { contentScopeSearchSequence += 1; clearTimeout(contentScopeSearchTimer); }
  });

  contentScopeSearch.addEventListener('input', () => {
    contentScopeSearchSequence += 1;
    clearTimeout(contentScopeSearchTimer);
    contentScopeSearchTimer = setTimeout(() => { void searchContentScope(); }, SEARCH_DELAY_MS);
  });

  contentScopeSearch.addEventListener('keydown', (event) => {
    const navigation = handleComboboxNavigation(
      event,
      contentScopeSearch,
      contentScopeResults,
      activeContentScopeResultIndex,
      'content-scope-option'
    );
    activeContentScopeResultIndex = navigation.index;
  });

  contentScopeEra.addEventListener('change', () => {
    contentSettingsChangedFields.add('scope');
    const selectedEra = contentScopeEra.value;
    if (selectedEra === '__all__') {
      contentScope.eras = [];
      renderContentScope();
      void saveContentSearchSettings();
      return;
    }
    if (selectedEra && selectedEra !== '__choose__') {
      addUniqueScopeValue('eras', selectedEra);
      return;
    }
    renderContentScope();
  });

  function chooseScopeCard(id) {
    clearContentSearch(true);
    contentSettingsChangedFields.add('scope');
    contentScope.cardId = String(id || '');
    if (contentScope.cardId) contentScope.books = [];
    renderContentScope();
    void saveContentSearchSettings();
  }

  async function searchInsideCard(id) {
    clearContentSearch(true);
    const ticket = contentSearchSequence;
    await ensureContentSearchReady();
    if (ticket !== contentSearchSequence) return;
    chooseScopeCard(id);
    closeContentSearchHistory();
    contentSettingsPanel.classList.add('hidden');
    contentSettingsButton.setAttribute('aria-expanded', 'false');
    contentSearchStatus.textContent = scopedCard()?.books?.length
      ? contentSettingsButton.dataset.tooltip
      : t('הכרטיס שנבחר אינו זמין לחיפוש. בחר כרטיס אחר או נקה את הסינון.');
    contentSearchInput.focus();
  }

  contentScopeCard.addEventListener('change', () => chooseScopeCard(contentScopeCard.value));

  document.addEventListener('book-home-language-applied', renderContentScope);

  contentSearchPrevious.addEventListener('click', () => { void navigateContentSearchPage(-1); });
  contentBookCountsPanel.addEventListener('toggle', () => { if (contentBookCountsPanel.open && contentBookCountsPanel.isConnected) renderContentBookCounts(); });

  contentSearchLoadMore.addEventListener('click', () => {
    void loadMoreContentSearchResults();
  });

  contentScopeBase.addEventListener('change', () => {
    contentSettingsChangedFields.add('scope');
    contentScope.baseBooksOnly = contentScopeBase.checked;
    renderContentScope();
    void saveContentSearchSettings();
  });

  Object.entries(contentSettingElements).forEach(([field, element]) => {
    element.addEventListener('input', () => { contentSettingsChangedFields.add(field); });
    element.addEventListener('change', () => {
      contentSettingsChangedFields.add(field);
      if (['wordMatchCount', 'distance', 'negativeDistance', 'limit'].includes(field)) {
        element.value = String(readContentSettingsFromForm()[field]);
      }
      updateContentSettingsAvailability();
      void saveContentSearchSettings();
    });
  });
  contentSettingElements.negativeQuery.addEventListener('input', () => {
    if (selectedContentMode === 'advanced') updateContentSettingsAvailability();
  });

  [contentAnyOrder, contentRegexEnabled, contentRegexCaseSensitive]
    .forEach((element) => element.addEventListener('change', () => {
      contentSettingsChangedFields.add(element === contentAnyOrder ? 'anyOrder' : element === contentRegexEnabled ? 'regexEnabled' : 'regexCaseSensitive');
      if (element === contentRegexEnabled) {
        contentSettingsChangedFields.add('anyOrder');
        contentRegexOptions.classList.toggle('hidden', !contentRegexEnabled.checked);
        contentAnyOrder.disabled = contentRegexEnabled.checked;
        if (contentRegexEnabled.checked) contentAnyOrder.checked = false;
      }
      void saveContentSearchSettings();
    }));

  contentModeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      if (selectedContentMode !== 'fuzzy') contentOptionsByMode[selectedContentMode] = readVisibleContentOptions();
      contentSettingsChangedFields.add('mode');
      contentSettingsChangedFields.add('optionsByMode');
      selectedContentMode = button.dataset.mode;
      updateContentSettingsAvailability(contentOptionsByMode[selectedContentMode] || {});
      void saveContentSearchSettings();
    });
  });

  contentResetSettings.addEventListener('click', () => {
    for (const field of Object.keys(defaultContentSearchSettings)) contentSettingsChangedFields.add(field);
    contentPerQueryState = { positive: null, negative: null };
    applyContentSettingsToForm(defaultContentSearchSettings);
    void saveContentSearchSettings();
  });

  importStudyLinksButton.addEventListener('click', () => { void requestStudyLinksImport(); });

  input.addEventListener('input', queueSearch);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && currentBooks.length) {
      event.preventDefault();
      selectFinderResult(activeResultIndex + 1);
      return;
    }
    if (event.key === 'ArrowUp' && currentBooks.length) {
      event.preventDefault();
      selectFinderResult(activeResultIndex - 1);
      return;
    }
    if (event.key === 'Home' && currentBooks.length) {
      event.preventDefault();
      selectFinderResult(0);
      return;
    }
    if (event.key === 'End' && currentBooks.length) {
      event.preventDefault();
      selectFinderResult(currentBooks.length - 1);
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      clearResults();
      return;
    }
    if (event.key === 'Enter' && currentBooks.length) {
      event.preventDefault();
      const selectedIndex = activeResultIndex >= 0 ? activeResultIndex : 0;
      const button = document.getElementById(`book-result-${selectedIndex}`);
      if (button) openBook(currentBooks[selectedIndex], button);
    }
  });
  input.addEventListener('blur', () => {
    clearTimeout(debounceTimer);
    const ticket = ++searchSequence;
    // Let a result button receive its click without closing a newer search.
    setTimeout(() => { if (ticket === searchSequence) clearResults(); }, 120);
  });

  let cardMenuTimer;
  let cardMenuTicket = 0;

  async function refreshCardMenu() {
    clearTimeout(cardMenuTimer);
    const ticket = ++cardMenuTicket;
    const revision = cardsSaveRevision;
    const generation = cardLoadGeneration;
    const available = () => runtimeBackgroundActive() && !activeCardsSave && !pendingCardsSave &&
      !document.querySelector('dialog[open]') && revision === cardsSaveRevision && generation === cardLoadGeneration;
    try {
      if (!available() || !cardBaseline) return;
      const result = await readCardCopies();
      if (!available() || ticket !== cardMenuTicket) return;
      if (cardsDataQuarantined !== !!result.problem || result.problem !== cardBaseline.problem || result.sdkKey !== cardBaseline.sdkKey ||
          result.localKey !== cardBaseline.localKey) {
        applyCardCopies(result);
        if (!addCardMenu.classList.contains('hidden')) positionAddCardMenu();
      }
    } finally {
      // Only an open menu needs polling. Isolated WebViews receive no
      // storage event when another instance updates its own local mirror.
      if (ticket === cardMenuTicket && runtimeBackgroundActive() && !addCardMenu.classList.contains('hidden')) {
        cardMenuTimer = setTimeout(() => {
          if (!addCardMenu.classList.contains('hidden')) void refreshCardMenu();
        }, 1500);
      }
    }
  }

  window.addEventListener('storage', event => {
    if (event.key === CARDS_STORAGE_KEY) void refreshCardMenu();
  });

  function focusFirstAddCardMenuItem() {
    const firstItem = addCardMenu.querySelector('[role="menuitem"]:not([disabled]):not(.hidden)');
    if (!(firstItem instanceof HTMLElement)) return;
    queueMicrotask(() => {
      try { firstItem.focus({ preventScroll: true }); } catch (_) { firstItem.focus(); }
    });
  }

  function positionAddCardMenu() {
    // The last shortcut can land at either edge of a wrapped row.
    const anchor = addCardButton.getBoundingClientRect();
    const bounds = cardShortcuts.getBoundingClientRect();
    const center = anchor.left + anchor.width / 2;
    const left = Math.max(bounds.left, Math.min(center - addCardMenu.offsetWidth / 2,
      bounds.right - addCardMenu.offsetWidth));
    addCardMenu.style.left = `${left - anchor.left}px`;
    const above = anchor.top - addCardButton.closest('.app-content').getBoundingClientRect().top;
    const below = window.innerHeight - anchor.bottom;
    addCardMenu.classList.toggle('opens-above', below < addCardMenu.offsetHeight + 8 && above > below);
  }

  addCardButton.addEventListener('click', (event) => {
    const willOpen = addCardMenu.classList.contains('hidden');
    addCardMenu.classList.toggle('hidden', !willOpen);
    addCardButton.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      positionAddCardMenu();
      void refreshCardMenu();
    }
    // Keyboard activation of the + button must enter the menu immediately.
    // Pointer activation keeps focus on the trigger, as users expect.
    if (willOpen && event.detail === 0) focusFirstAddCardMenuItem();
  });

  window.addEventListener('resize', () => {
    if (!addCardMenu.classList.contains('hidden')) positionAddCardMenu();
  });

  addCardMenu.addEventListener('keydown', (event) => {
    const items = [...addCardMenu.querySelectorAll('[role="menuitem"]:not([disabled]):not(.hidden)')]
      .filter((item) => item instanceof HTMLElement);
    if (!items.length) return;
    const currentIndex = Math.max(0, items.indexOf(document.activeElement));
    let nextIndex = currentIndex;
    if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % items.length;
    else if (event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + items.length) % items.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;
    else if (event.key === 'Escape' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      addCardMenu.classList.add('hidden');
      addCardButton.setAttribute('aria-expanded', 'false');
      try { addCardButton.focus({ preventScroll: true }); } catch (_) { addCardButton.focus(); }
      return;
    } else return;
    event.preventDefault();
    try { items[nextIndex].focus({ preventScroll: true }); } catch (_) { items[nextIndex].focus(); }
  });

  addCardMenu.addEventListener('click', (event) => {
    const action = event.target?.dataset?.cardAction;
    if (!action) return;
    if (action === 'trash' || action === 'backup') {
      addCardMenu.classList.add('hidden');
      addCardButton.setAttribute('aria-expanded', 'false');
      if (action === 'trash') showCardTrash();
      else showCardBackup();
    } else if (action === 'empty') {
      addCardMenu.classList.add('hidden');
      addCardButton.setAttribute('aria-expanded', 'false');
      openCardEditor();
    } else if (action === 'open-books') {
      void createFromOpenBooks();
    } else if (action === 'show-hidden') {
      openHiddenCardsDialog();
    }
  });

  document.getElementById('closeDialogButton').addEventListener('click', () => closeCardEditor());
  document.getElementById('cancelButton').addEventListener('click', () => closeCardEditor());
  showHiddenPluginsButton.addEventListener('click', openHiddenPluginsDialog);
  document.getElementById('hiddenPluginsCloseButton').addEventListener('click', closeHiddenPluginsDialog);
  hiddenPluginsCancelButton.addEventListener('click', closeHiddenPluginsDialog);
  hiddenPluginsDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeHiddenPluginsDialog();
  });
  hiddenPluginsGrid.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target.type === 'checkbox') {
      event.preventDefault();
      event.target.checked = !event.target.checked;
      updateHiddenPluginsShowButton();
    }
  });
  hiddenPluginsShowButton.addEventListener('click', async () => {
    const selected = selectedHiddenPluginKeys();
    if (selected.length && await changeHiddenPluginPreferences(selected, false) && hiddenPluginsDialog.open) {
      closeHiddenPluginsDialog();
    }
  });
  hiddenCardsCloseButton.addEventListener('click', closeHiddenCardsDialog);
  hiddenCardsCancelButton.addEventListener('click', closeHiddenCardsDialog);
  hiddenCardsShowButton.addEventListener('click', () => {
    const selected = selectedHiddenCardIds();
    if (selected.length) void showHiddenCardsOnHome(selected);
  });
  hiddenCardsGrid.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeHiddenCardsDialog();
      return;
    }
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement &&
        event.target.type === 'checkbox') {
      event.preventDefault();
      event.target.checked = !event.target.checked;
      event.target.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  hiddenCardsDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeHiddenCardsDialog();
  });


  cardBookSearch.addEventListener('input', () => {
    hideCardSuggestions();
    cardSuggestionTimer = setTimeout(
      () => { void searchBooksForCard(cardBookSearch.value); },
      CARD_SEARCH_DELAY_MS
    );
  });

  cardBookSearch.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && cardSuggestionMatches.length) {
      event.preventDefault();
      activeCardBookResultIndex = Math.min(
        cardSuggestionMatches.length - 1,
        activeCardBookResultIndex + 1
      );
      renderCardSuggestions();
      return;
    }
    if (event.key === 'ArrowUp' && cardSuggestionMatches.length) {
      event.preventDefault();
      activeCardBookResultIndex = Math.max(0, activeCardBookResultIndex - 1);
      renderCardSuggestions();
      return;
    }
    if (event.key === 'Home' && cardSuggestionMatches.length) {
      event.preventDefault();
      activeCardBookResultIndex = 0;
      renderCardSuggestions();
      return;
    }
    if (event.key === 'End' && cardSuggestionMatches.length) {
      event.preventDefault();
      activeCardBookResultIndex = cardSuggestionMatches.length - 1;
      renderCardSuggestions();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      hideCardSuggestions();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const selected = activeCardBookResultIndex >= 0
        ? cardSuggestionMatches[activeCardBookResultIndex]
        : cardSuggestionMatches[0];
      if (selected) void confirmAndAddEditorBook(selected);
      else void previewSearchMatches();
    }
  });

  cardBookSearch.addEventListener('blur', () => {
    setTimeout(hideCardSuggestions, 120);
  });

  document.getElementById('searchBookButton').addEventListener('click', () => {
    clearTimeout(cardSuggestionTimer);
    void previewSearchMatches();
  });

  document.getElementById('parseLinksButton').addEventListener('click', () => {
    void addEditorLinks();
  });

  advancedCardOptionsButton.addEventListener('click', () => {
    const willOpen = advancedCardOptions.classList.contains('hidden');
    advancedCardOptions.classList.toggle('hidden', !willOpen);
    advancedCardOptionsButton.setAttribute('aria-expanded', String(willOpen));
    renderCardLayoutRules();
    if (willOpen) {
      addCardLayoutRuleButton?.focus();
    }
  })

  addCardLayoutRuleButton?.addEventListener('click', addCardLayoutRule);;

  cardConflictDefault.addEventListener('change', () => {
    editingConflictDefault = cardConflictDefault.value;
  });

  cardName.addEventListener('input', () => {
    if (cardName.value.trim()) setCardNameError('');
  });

  cardEditorForm.addEventListener('input', persistCardEditorRecovery);
  cardEditorForm.addEventListener('change', persistCardEditorRecovery);

  restoreCardDraftButton.addEventListener('click', () => {
    const current = flushCardEditorRecovery();
    if (current === false) return;
    const previous = suspendedCardDrafts.filter((draft) => draft.draftId !== currentCardDraftId).at(-1);
    if (!previous) return;

    if (current) {
      suspendedCardDrafts = suspendedCardDrafts.filter((draft) =>
        draft.draftId !== current.draftId
      );
      suspendedCardDrafts.unshift(current);
    }

    const selectedIndex = suspendedCardDrafts.findIndex((draft) =>
      draft.draftId === previous.draftId
    );
    if (selectedIndex < 0) return;
    const [selected] = suspendedCardDrafts.splice(selectedIndex, 1);
    persistSuspendedCardDrafts();

    if (cardEditor.open) cardEditor.close();
    if (restoreCardEditorDraft(selected)) setCardStatus('הטיוטה הקודמת נפתחה. הטיוטה שעבדת עליה נשמרה ברקע.');
  });

  window.addEventListener('beforeunload', flushCardEditorRecovery);

  toolbarCardSearch.addEventListener('input', () => {
    activeToolbarCardIndex = -1;
    renderToolbarCardChoices();
  });

  toolbarCardSearch.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeToolbarCardPicker();
      return;
    }

    const result = handleComboboxNavigation(
      event,
      toolbarCardSearch,
      toolbarCardList,
      activeToolbarCardIndex,
      'toolbar-card-option'
    );
    if (result.handled) activeToolbarCardIndex = result.index;
  });

  document.getElementById('toolbarCardNew').addEventListener('click', () => {
    const book = pendingToolbarBook;
    closeToolbarCardPicker();
    if (book) createCardFromToolbar(book);
  });
  toolbarCardCancel.addEventListener('click', closeToolbarCardPicker);
  toolbarCardDialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeToolbarCardPicker();
  });

  cardEditor.addEventListener('focusin', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || target.classList.contains('drag-handle')) return;
    cardEditor.querySelectorAll('.editor-keyboard-focus').forEach((node) => {
      if (node !== target) node.classList.remove('editor-keyboard-focus');
    });
    target.classList.add('editor-keyboard-focus');
  });

  cardEditor.addEventListener('focusout', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    setTimeout(() => {
      if (document.activeElement !== target) target.classList.remove('editor-keyboard-focus');
    }, 0);
  });

  cardEditor.addEventListener('cancel', (event) => {
    event.preventDefault();
    if (cardEditorForm.getAttribute('aria-busy') !== 'true') closeCardEditor();
  });

  document.getElementById('retry-cards').onclick = () => { cardsLoadPromise = loadCards(); };
  async function refreshEditorCards(asCopy) {
    if (activeCardsSave || !cardEditor.open) return;
    const draftId = currentCardDraftId;
    flushCardEditorRecovery();
    await (cardsLoadPromise = loadCards());
    if (!cardEditor.open || draftId !== currentCardDraftId) return;
    if (cardsDataQuarantined) { setCardStatus(t('לא ניתן לטעון כעת את הכרטיסים.'), true); return; }
    if (asCopy) {
      editingCardId = null;
      editorOriginalCard = null;
      deleteCardButton.classList.add('hidden');
      cardEditorTitle.textContent = t('כרטיס חדש');
      cardName.value = cardName.value.slice(0, 68) + ' (' + t('עותק') + ')';
      flushCardEditorRecovery();
    } else if (editingCardId && JSON.stringify(cards.find(item => item.id === editingCardId)) !== editorOriginalCard) {
      setCardStatus(t('הכרטיס המקורי השתנה. אפשר לערוך את הטיוטה כעותק.'), true);
      return;
    }
    document.getElementById('card-conflict').classList.add('hidden');
    setCardStatus(t('הטיוטה נשארה בעורך. אפשר לשמור כעת.'));
  }
  document.getElementById('card-retry-draft').onclick = () => refreshEditorCards(false);
  document.getElementById('card-copy-draft').onclick = () => refreshEditorCards(true);

  cardEditorForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (cardEditorForm.getAttribute('aria-busy') === 'true') return;
    flushCardEditorRecovery();
    if (!editorDataWithinLimits(editingCardBooks, editingCardLayoutRules)) return;
    if (editingCardLayoutRules.some((rule) =>
      rule.mode === 'side' ? rule.bookIndexes.length !== 2 : rule.bookIndexes.length < 1)) {
      setCardStatus('יש להשלים את בחירת הספרים בקבוצות הפתיחה או להסיר קבוצה ריקה לפני השמירה.', true);
      advancedCardOptions.classList.remove('hidden');
      advancedCardOptionsButton.setAttribute('aria-expanded', 'true');
      renderCardLayoutRules();
      return;
    }

    if (editingCardId && JSON.stringify(cards.find(card => card.id === editingCardId)) !== editorOriginalCard) {
      document.getElementById('card-conflict').classList.remove('hidden');
      setCardStatus(staleCardsError().message, true);
      return;
    }
    let name = cardName.value.trim();

    if (!name) {
      setCardNameError('יש להזין שם לכרטיס.');
      setCardStatus('יש להזין שם לכרטיס.', true);
      cardName.focus();
      return;
    }

    if (name.length > 80) {
      setCardNameError('שם הכרטיס יכול להכיל עד 80 תווים.');
      setCardStatus('שם הכרטיס יכול להכיל עד 80 תווים.', true);
      cardName.focus();
      return;
    }
    setCardNameError('');

    if (cardLinks.value.trim()) {
      showPendingEditorInput(
        'יש קישורים שטרם נוספו',
        'בתיבת הקישורים נשארו קישורים שלא נוספו לרשימת הספרים.\nלחץ על “הוסף מהקישורים” ולאחר מכן שמור שוב.',
        cardLinks
      );
      return;
    }

    if (cardBookSearch.value.trim()) {
      showPendingEditorInput(
        'יש שם ספר שטרם נוסף',
        'בתיבת החיפוש נשאר שם ספר שלא נוסף לרשימת הספרים.\nלחץ על “חפש ספר”, אשר את הספר ולאחר מכן שמור שוב.',
        cardBookSearch
      );
      return;
    }

    if (!editingCardBooks.length) {
      if (!editingCardId) {
        setCardStatus('לא ניתן ליצור כרטיס ריק. יש להוסיף לפחות ספר או מבואה אחת.', true);
        cardBookSearch.focus();
        return;
      }

      const existing = cards.find((card) => card.id === editingCardId);
      if (!existing) {
        setCardStatus('לא ניתן לשמור כרטיס ריק.', true);
        return;
      }

      const choice = await askEmptyEditorCard(existing);
      if (choice === 'delete') {
        await deleteCard(existing, { confirmed: true });
      } else {
        setCardStatus('הכרטיס לא נשמר. יש להוסיף לפחות ספר או מבואה אחת.', true);
        setTimeout(() => cardBookSearch.focus(), 0);
      }
      return;
    }

    if (editorCardNameExists(name)) {
      const selectedName = await askEditorCardNameConflict(name);
      if (!selectedName) {
        setCardStatus('יצירת הכרטיס בוטלה. אפשר לבחור שם אחר ולהמשיך בעריכה.');
        return;
      }
      name = selectedName;
      cardName.value = name;
    }

    const layoutProblem = cardLayoutProblem(editingCardLayoutRules, editingCardBooks);
    if (layoutProblem) {
      setCardStatus(layoutProblem, true);
      advancedCardOptions.classList.remove('hidden');
      advancedCardOptionsButton.setAttribute('aria-expanded', 'true');
      renderCardLayoutRules();
      return;
    }
    const saveButton = document.getElementById('saveGroupButton');
    const cancelButton = document.getElementById('cancelButton');
    const closeButton = document.getElementById('closeDialogButton');
    const previous = cloneData(cards);
    const existingIndex = cards.findIndex((card) => card.id === editingCardId);

    setEditorButtonBusy(saveButton, true, 'שומר…');
    cancelButton.disabled = true;
    closeButton.disabled = true;
    deleteCardButton.disabled = true;
    cardEditorForm.setAttribute('aria-busy', 'true');

    const nextCard = sanitizeCard({
      id: editingCardId || makeCardId(),
      name,
      books: editingCardBooks,
      conflictDefault: editingConflictDefault,
      layoutRules: cloneData(editingCardLayoutRules),
      hiddenFromHome: existingIndex >= 0 && cards[existingIndex].hiddenFromHome === true,
      createdAt: existingIndex >= 0
        ? cards[existingIndex].createdAt
        : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    if (existingIndex >= 0) cards[existingIndex] = nextCard;
    else cards.push(nextCard);
    renderCards();

    try {
      const receipt = await saveCards();
      cardsStatus.textContent = '';
      if (searchUI('preview').open) {
        searchUI('preview-feedback').textContent = t(receipt.sdkSaved
          ? 'השמירה הושלמה.' : 'הכרטיס נשמר בגיבוי המקומי בלבד.');
      }
      suspendedCardDrafts = suspendedCardDrafts.filter((draft) =>
        (!editingCardId || draft.cardId !== editingCardId) && draft.draftId !== currentCardDraftId
      );
      persistSuspendedCardDrafts();
      closeCardEditor();
    } catch (error) {
      if (error?.rollbackAllowed !== false) cards = previous;
      renderCards();
      if (error.code === 'CARD_SAVE_STALE_INSTANCE') document.getElementById('card-conflict').classList.remove('hidden');
      setCardStatus(['CARD_SAVE_BUSY','CARD_SAVE_STALE_INSTANCE'].includes(error?.code)
        ? error.message : 'שמירת הכרטיס נכשלה.', true);
      console.error('[home-page] Card saving failed', error);
    } finally {
      setEditorButtonBusy(saveButton, false);
      cancelButton.disabled = false;
      closeButton.disabled = false;
      deleteCardButton.disabled = false;
      cardEditorForm.removeAttribute('aria-busy');
    }
  });

  deleteCardButton.addEventListener('click', async () => {
    const card = cards.find((item) => item.id === editingCardId);
    if (card && JSON.stringify(card) === editorOriginalCard) await deleteCard(card);
    else {
      document.getElementById('card-conflict').classList.remove('hidden');
      setCardStatus(staleCardsError().message, true);
    }
  });


  document.addEventListener('click', (event) => {
    if (!event.target.closest?.('.card-actions-menu') &&
        !event.target.closest?.('.card-more')) {
      closeCardActionsMenus();
    }
    if (!event.target.closest?.('#add-card-wrap')) {
      addCardMenu.classList.add('hidden');
      addCardButton.setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest?.('#add-card-wrap')) {
      addCardMenu.classList.add('hidden');
      addCardButton.setAttribute('aria-expanded', 'false');
    }
    // Keep the advanced settings open while interacting anywhere inside the
    // content-search form, including editing the search query itself.
    if (!event.target.closest?.('#content-search-form')) {
      contentSettingsPanel.classList.add('hidden');
      contentSettingsButton.setAttribute('aria-expanded', 'false');
    }
    if (!event.target.closest?.('.content-search-history') &&
        !event.target.closest?.('#content-search-history-button')) {
      closeContentSearchHistory();
    }
    if (!event.target.closest?.('.content-scope-wrap')) {
      contentScopeMenu.classList.add('hidden');
      contentScopeSearchSequence += 1;
      clearTimeout(contentScopeSearchTimer);
      contentScopeButton.setAttribute('aria-expanded', 'false');
      activeContentScopeResultIndex = -1;
      contentScopeSearch.setAttribute('aria-expanded', 'false');
      contentScopeSearch.removeAttribute('aria-activedescendant');
    }
    if (!event.target.closest?.('.book-name-actions')) {
      cardBookResults.classList.add('hidden');
      activeCardBookResultIndex = -1;
      cardBookSearch.setAttribute('aria-expanded', 'false');
      cardBookSearch.removeAttribute('aria-activedescendant');
    }
  }, true);

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const returnToContentSettingsButton = contentSettingsPanel.contains(document.activeElement);
    closeCardActionsMenus();
    addCardMenu.classList.add('hidden');
    addCardButton.setAttribute('aria-expanded', 'false');
    contentSettingsPanel.classList.add('hidden');
    contentSettingsButton.setAttribute('aria-expanded', 'false');
    if (returnToContentSettingsButton) {
      event.preventDefault();
      queueMicrotask(() => focusContentSettingsTarget(contentSettingsButton));
    }
    contentScopeMenu.classList.add('hidden');
      contentScopeSearchSequence += 1;
      clearTimeout(contentScopeSearchTimer);
    contentScopeButton.setAttribute('aria-expanded', 'false');
    activeContentScopeResultIndex = -1;
    contentScopeSearch.setAttribute('aria-expanded', 'false');
    contentScopeSearch.removeAttribute('aria-activedescendant');
    closeContentSearchHistory();
  });

  closedHistoryLoadMoreButton.addEventListener('click', () => {
    closedHistoryVisibleLimit += 10;
    renderClosedHistory(closedHistoryBooks);
  });
  function stopHomeSpeculativeWork({ showMessage = false } = {}) {
    flushCardEditorRecovery();
    cancelEditorBackgroundWork();
    contentScopeSearchSequence += 1;
    clearTimeout(contentScopeSearchTimer);
    void cancelActiveContentSearch({ showMessage });
  }

  function stopRuntimeBackgroundWork() {
    dismissHomeTooltip();
    runtimePaused = true;
    runtimeGeneration += 1;
    searchSequence += 1;
    clearTimeout(debounceTimer);
    closedHistoryRefreshPending = null;
    pluginInstalledSyncPending = false;
    ++connectivityGeneration;
    storeConnectivityPending = false;
    hostConnectivityKnown = false;
    clearTimeout(toolRetryTimer);
    clearTimeout(cardMenuTimer);
    ++cardMenuTicket;
    stopStoreRequests();
    stopClosedBooksMonitor();
    // Non-stream SDK calls may already be running, but no queued request or
    // follow-on tree/metadata chain may start after this point.
    for (const entry of libraryMetadataQueue.splice(0)) entry.resolve(null);
    libraryTreePromise = null;
  }

  function resumeRuntimeBackgroundWork() {
    runtimePaused = false;
    if (!addCardMenu.classList.contains('hidden')) void refreshCardMenu();
    pumpBookMetadataQueue();
    if (!hostConnectivityKnown && !pluginSuspended) void refreshStoreConnectivity();
    else if (hostConnectivityKnown && storeCacheAllowed()) void syncStoreIcons();
    if (toolIconsPending && runtimeBackgroundActive()) void syncPluginIconSources();
  }

  refreshClosedHistoryButton.addEventListener('click', () => void loadClosedHistory({ force: true, resetExpansion: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      stopHomeSpeculativeWork();
      stopRuntimeBackgroundWork();
      return;
    }
    if (!pluginSuspended) {
      resumeRuntimeBackgroundWork();
      void resumeContentSearchPresentation();
      void loadClosedHistory();
      startClosedBooksMonitor();
      const active = document.activeElement;
      const hasMeaningfulFocus = active && active !== document.body && active !== document.documentElement;
      if (!hasMeaningfulFocus) focusBookSearchOnActivation();
    }
  });
  window.addEventListener('pageshow', () => {
    if (!pluginSuspended) {
      resumeRuntimeBackgroundWork();
      void resumeContentSearchPresentation();
      void loadClosedHistory();
      startClosedBooksMonitor();
    }
  });
  window.addEventListener('pagehide', () => {
    if (activationFocusTimer) { clearInterval(activationFocusTimer); activationFocusTimer = null; }
    stopHomeSpeculativeWork();
    stopRuntimeBackgroundWork();
  });

  let activationFocusTimer = null;
  let activationFocusStartedAt = 0;

  function focusBookSearchOnActivation({ force = false } = {}) {
    // document.activeElement alone is not enough in a desktop WebView: the
    // input can be the active DOM element while Windows keyboard focus is
    // still held by the Flutter host.  document.hasFocus() tells us whether
    // this browsing context really owns keyboard focus.
    const tryFocus = () => {
      if (!input || !input.isConnected || input.disabled) return false;
      const active = document.activeElement;
      const userAlreadyFocusedSomething = active &&
        active !== document.body && active !== document.documentElement && active !== input;
      if (userAlreadyFocusedSomething && !force) return true;

      try { window.focus(); } catch (_) {}
      try {
        input.focus({ preventScroll: true });
      } catch (_) {
        try { input.focus(); } catch (_) {}
      }
      return document.activeElement === input && document.hasFocus();
    };

    if (activationFocusTimer) {
      clearInterval(activationFocusTimer);
      activationFocusTimer = null;
    }

    activationFocusStartedAt = Date.now();
    if (tryFocus()) return;

    // Flutter/WebView2 can attach the platform view after plugin.boot.  Keep
    // requesting native focus for a short activation window instead of
    // treating DOM focus as success. Stop as soon as the WebView really owns
    // keyboard focus or the user intentionally focuses another control.
    activationFocusTimer = setInterval(() => {
      if (tryFocus() || Date.now() - activationFocusStartedAt > 2500) {
        clearInterval(activationFocusTimer);
        activationFocusTimer = null;
      }
    }, 50);
  }

  // If a key event reaches the page while focus is temporarily on body/html,
  // route it back into book search. This also makes the first printable key
  // useful instead of losing it during a focus hand-off.
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (document.querySelector('dialog[open]')) return;
    const active = document.activeElement;
    const looseFocus = !active || active === document.body || active === document.documentElement;
    if (!looseFocus) return;

    try { window.focus(); } catch (_) {}
    try { input.focus({ preventScroll: true }); } catch (_) { try { input.focus(); } catch (_) {} }

    // Arrow navigation can now be handled by the existing capture listener.
    // For a printable first key, insert it explicitly because the original
    // keydown target was body/html and the browser will not retarget it.
    if (event.key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      const start = Number.isInteger(input.selectionStart) ? input.selectionStart : input.value.length;
      const end = Number.isInteger(input.selectionEnd) ? input.selectionEnd : start;
      input.setRangeText(event.key, start, end, 'end');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, true);

  window.addEventListener('unhandledrejection', (event) => {
    const details = hostErrorDetails(event.reason);
    console.error('[home-page] Unhandled promise rejection', details);
  });

  window.addEventListener('focus', () => {
    const active = document.activeElement;
    if (!active || active === document.body || active === document.documentElement) {
      focusBookSearchOnActivation();
    }
  });

  newHomeButton.addEventListener('click', () => { void requestNewHomeTab(); });
  document.addEventListener('pointerdown', markHomeInstanceUsed, true);
  document.addEventListener('keydown', markHomeInstanceUsed, true);

  window.Otzaria.on('plugin.boot', (payload) => {
    if (payload?.restore) markHomeInstanceUsed();
    pluginSuspended = false;
    runtimePaused = false;
    window.HomeDiagnostics?.attachSdk?.();
    contentSearchHostVersion = String(payload?.app?.version || '');
    supportsNewHome = !contentSearchHostVersion || comparePluginVersions(contentSearchHostVersion, '0.9.99') >= 0;
    hostOffline = payload?.connectivity?.isOfflineMode === true || payload?.connectivity?.isOnline === false;
    const settingsReady = refreshHomeSettings();
    focusBookSearchOnActivation({ force: true });
    applyTheme(payload?.theme);
    applyHostLanguage(payload?.app?.language || 'he', payload?.app?.textDirection || 'rtl');
    // Independent local content must not wait for permission RPCs, navigation
    // registration, the store network, or unopened advanced search panels.
    if (!cardsLoadPromise) {
      cardsLoadPromise = loadCards();
      loadCardEditorDrafts();
    }
    void cardsLoadPromise;
    void loadClosedHistory({ force: true, resetExpansion: true });
    startClosedBooksMonitor();
    void ensureReferenceFinderSettings();
    void Promise.all([settingsReady, syncGrantedPermissions(payload?.permissions)]).then(() => {
      syncHomeSettingsControls();
      if (useStoreIcons() && !hostConnectivityKnown && !storeConnectivityPending) void refreshStoreConnectivity();
      initializeInstalledPluginShortcutsOnce();
    });
    void settingsReady.then(registerHomeNewTabPage);
  });

  window.Otzaria.on('plugin.page_opened', (data) => {
    if (pluginSuspended && !homeSettingsSaving) void refreshHomeSettings();
    void handleHomeNewTabRequest(data);
    if (data?.openedBy === 'study-links') void receiveStudyLinksTransfer(data);
    pluginSuspended = false;
    resumeRuntimeBackgroundWork();
    void resumeContentSearchPresentation();
    // Do not reload plugin shortcuts here. page_opened can target an already-live
    // WebView and rebuilding the icon nodes would make them flash on activation.
    initializeInstalledPluginShortcutsOnce();
    void loadClosedHistory({ force: true, resetExpansion: true });
    startClosedBooksMonitor();
    focusBookSearchOnActivation();
  });

  window.Otzaria.on('plugin.suspended', () => {
    markHomeInstanceUsed();
    if (pendingCardOpenResume) {
      logCardEvent('info', 'plugin.suspendedDuringOpen', pendingCardOpenResume);
    }
    if (activationFocusTimer) { clearInterval(activationFocusTimer); activationFocusTimer = null; }
    if (cardEditor.open) stashCurrentCardDraft();
    stopHomeSpeculativeWork({ showMessage: true });
    pluginSuspended = true;
    stopRuntimeBackgroundWork();
    clearTimeout(debounceTimer);
    clearTimeout(cardSearchTimer);
    clearTimeout(cardSuggestionTimer);
    clearTimeout(contentScopeSearchTimer);
  });

  window.Otzaria.on('plugin.resumed', () => {
    markHomeInstanceUsed();
    if (!homeSettingsSaving) void refreshHomeSettings();
    if (!hiddenPluginPreferencesSaving) hiddenPluginPreferencesLoaded = false;
    // Another instance may have saved cards while this one was suspended.
    if (!cardEditor.open && !cardManager.open && !activeCardsSave && !pendingCardsSave) cardsLoadPromise = loadCards();
    pluginSuspended = false;
    resumeRuntimeBackgroundWork();
    void resumeContentSearchPresentation();
    if (pendingCardOpenResume) {
      // Do not cancel a card-open operation on resume. The open routine
      // verifies actual reader state and retries any book that is still missing.
      logCardEvent('info', 'plugin.resumedDuringOpen', pendingCardOpenResume);
    }
    void syncHostLanguage();
    // Resume checks only whether plugins were added/removed. Existing shortcut
    // and icon DOM nodes are preserved, so there is no visual refresh or blink.
    void syncGrantedPermissions().then(() => {
      syncHomeSettingsControls();
      void refreshStoreConnectivity();
      return syncInstalledPluginShortcutsIncrementally();
    });
    setTimeout(() => { void syncHostLanguage(); }, 60);
    focusBookSearchOnActivation({ force: true });
    void loadClosedHistory({ force: true, resetExpansion: true });
    startClosedBooksMonitor();
  });

  window.Otzaria.on('plugin.permissions_changed', (payload) => {
    const permissions = Array.isArray(payload?.permissions) ? payload.permissions : [];
    permissionsRevision += 1;
    grantedPermissions = new Set(permissions.map(String));
    syncHomeSettingsControls();
    void refreshStoreConnectivity();
    void syncInstalledPluginShortcutsIncrementally();
  });

  window.Otzaria.on('reader.current_book_changed', () => {
    if (!pluginSuspended) void loadClosedHistory({ force: true });
  });

  window.Otzaria.on('reader.toolbar_item_clicked', (payload) => {
    void handleCardToolbarItemClick(payload);
  });

  function extractHostLanguage(payload) {
    const key = String(payload?.key ?? payload?.settingKey ?? payload?.name ?? '');
    const keys = Array.isArray(payload?.keys) ? payload.keys.map(String) : [];
    const values = payload?.values && typeof payload.values === 'object' ? payload.values : null;
    const settings = payload?.settings && typeof payload.settings === 'object' ? payload.settings : null;
    const language =
      payload?.app?.language ??
      payload?.language ??
      payload?.newValue ??
      payload?.value ??
      values?.['key-settings-language'] ??
      values?.language ??
      settings?.['key-settings-language'] ??
      settings?.language;
    const mentionsLanguage =
      !key ||
      key === 'key-settings-language' ||
      key === 'language' ||
      keys.includes('key-settings-language') ||
      keys.includes('language') ||
      language != null;
    return mentionsLanguage && language != null ? String(language) : null;
  }

  function t(value) {
    return window.HomeI18n?.t ? window.HomeI18n.t(value) : String(value ?? '');
  }

  function applyStaticLanguageUi(isEnglish) {
    const bookSearch = document.getElementById('book-search');
    const contentSearch = document.getElementById('content-search');
    const contentSubmit = document.getElementById('content-search-submit');
    const searchForm = document.getElementById('search-form');
    const contentForm = document.getElementById('content-search-form');

    if (bookSearch) {
      bookSearch.placeholder = isEnglish
        ? 'Find a book, for example: בראשית פרק א׳'
        : 'איתור ספר, לדוגמא: בראשית פרק א׳';
      bookSearch.setAttribute('aria-label', bookSearch.placeholder);
    }
    if (contentSearch) {
      contentSearch.placeholder = isEnglish ? 'Search in books' : 'חיפוש בתוך הספרים';
      contentSearch.setAttribute('aria-label', contentSearch.placeholder);
    }
    if (contentSubmit) {
      contentSubmit.setAttribute('aria-label', isEnglish ? 'Search in books' : 'חפש בתוך הספרים');
    }
    if (searchForm) searchForm.setAttribute('aria-label', isEnglish ? 'Find a book' : 'איתור ספר');
    if (contentForm) contentForm.setAttribute('aria-label', isEnglish ? 'Search in books' : 'חיפוש בתוך הספרים');
  }

  function applyHostLanguage(language, direction = null) {
    if (!language) return false;
    const previousDirection = document.documentElement.dir;
    const isEnglish = /^en(?:-|$)|^english/i.test(String(language));
    window.HomeI18n?.setLanguage(language, direction || (isEnglish ? 'ltr' : 'rtl'));
    // These two search placeholders are host-facing static UI and must not
    // depend on MutationObserver timing. Force them after every language sync.
    applyStaticLanguageUi(isEnglish);
    if (lastHostTheme) applyTheme(lastHostTheme);
    if (previousDirection !== document.documentElement.dir && pluginShortcutsInitializedThisInstance) {
      void syncPluginIconSources();
    }
    document.dispatchEvent(new CustomEvent('book-home-language-applied', {
      detail: { language: isEnglish ? 'en' : 'he', direction: document.documentElement.dir }
    }));
    return true;
  }

  async function syncHostLanguage(payload = null) {
    const fromEvent = extractHostLanguage(payload);
    if (fromEvent) return applyHostLanguage(fromEvent, payload?.app?.textDirection ?? payload?.textDirection);
    try {
      const response = await window.Otzaria.call('app.getLocale', {});
      const locale = response?.data ?? response;
      const language = locale?.language ?? locale?.locale;
      if (language) return applyHostLanguage(String(language), locale?.textDirection);
    } catch (_) {}
    return false;
  }

  window.Otzaria.on('settings.changed', (payload) => {
    if (payload?.key === 'key-offline-mode') {
      if (payload.newValue === true) {
        ++connectivityGeneration;
        storeConnectivityPending = false;
        hostOffline = true;
        hostConnectivityKnown = true;
        void syncStoreIcons();
      } else {
        void refreshStoreConnectivity();
      }
      return;
    }
    if (payload?.key === 'key-settings-language' && payload?.newValue != null) {
      applyHostLanguage(String(payload.newValue));
      return;
    }
    void syncHostLanguage(payload);
  });

  window.Otzaria.on('theme.changed', theme => {
    applyTheme(theme);
    if (pluginShortcutsInitializedThisInstance) void syncPluginIconSources();
  });



  // Full keyboard accessibility layer.
  function keyboardFocusable(root = document) {
    return [...root.querySelectorAll('button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      .filter(homeNavVisible);
  }

  function spatialNeighbor(items, current, key) {
    const r = current.getBoundingClientRect();
    const ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    const vertical = key === 'ArrowUp' || key === 'ArrowDown';
    const sign = (key === 'ArrowLeft' || key === 'ArrowUp') ? -1 : 1;
    const ranked = items.filter(x => x !== current).map(item => {
      const q=item.getBoundingClientRect(), x=q.left+q.width/2, y=q.top+q.height/2;
      const primary = vertical ? y-oy : x-ox;
      const secondary = vertical ? Math.abs(x-ox) : Math.abs(y-oy);
      return {item,primary,secondary,score:Math.abs(primary)+secondary*0.35};
    }).filter(x => sign < 0 ? x.primary < -2 : x.primary > 2).sort((a,b)=>a.score-b.score);
    return ranked[0]?.item || null;
  }

  // Single keyboard-navigation state container. New navigation rules should
  // update this object instead of introducing unrelated ad-hoc focus state.
  const keyboardNavigationState = {
    lastDirection: null,
    lastTargetId: null
  };

  function focusKeyboardTarget(element, { selectText = true } = {}) {
    if (!(element instanceof HTMLElement)) return false;
    cardEditor?.querySelectorAll('.editor-keyboard-focus').forEach((node) => {
      if (node !== element) node.classList.remove('editor-keyboard-focus');
    });
    try { element.focus({ preventScroll: true }); } catch (_) { element.focus(); }
    if (document.activeElement !== element) {
      try { element.focus(); } catch (_) {}
    }
    if (document.activeElement !== element) return false;
    if (cardEditor?.open && cardEditor.contains(element) && !element.classList.contains('drag-handle')) {
      element.classList.add('editor-keyboard-focus');
    }
    keyboardNavigationState.lastTargetId = element.id || element.dataset?.bookIndex || element.dataset?.action || null;
    element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    // Page/index fields are the primary entry point into each book row. Select
    // the current number when keyboard navigation lands there so the next
    // typed number replaces it immediately instead of being appended.
    if (selectText && element instanceof HTMLInputElement && element.classList.contains('index-input')) {
      try { element.select(); } catch (_) {}
    }
    return true;
  }

  let editorKeyboardReturn = null;

  function rememberEditorKeyboardMove(from, to, key, { selectText = true } = {}) {
    if (!(from instanceof HTMLElement) || !(to instanceof HTMLElement)) return false;
    const opposite = {
      ArrowUp: 'ArrowDown', ArrowDown: 'ArrowUp',
      ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft'
    }[key];
    editorKeyboardReturn = opposite ? { from, to, opposite } : null;
    return focusKeyboardTarget(to, { selectText });
  }

  function useEditorKeyboardReturn(target, key) {
    const back = editorKeyboardReturn;
    if (!back || back.to !== target || back.opposite !== key || !back.from?.isConnected || !homeNavVisible(back.from)) {
      return false;
    }
    const destination = back.from;
    editorKeyboardReturn = null;
    return focusKeyboardTarget(destination);
  }

  function editorBookKeyboardItems(bookCard) {
    if (!(bookCard instanceof HTMLElement)) return [];
    // Deliberately excludes .drag-handle. Reordering by drag remains mouse-only;
    // keyboard navigation is reserved for controls that actually edit the book.
    return [
      ...bookCard.querySelectorAll(
        '.index-input, .position-toc-button, .position-toc-select, .remove-position, ' +
        '.position-mode-select, .move-book-up, .move-book-down, .duplicate-book-position, .remove-book'
      )
    ].filter(homeNavVisible).filter((item) => !item.hasAttribute('disabled'));
  }

  function editorPositionInputs() {
    return [...cardBooks.querySelectorAll('.book-card .position-entry .index-input')]
      .filter(homeNavVisible).filter((item) => !item.hasAttribute('disabled'));
  }

  function firstEditorBookPositionInput() {
    return editorPositionInputs()[0] || null;
  }

  function editorPositionInputForControl(target) {
    if (!(target instanceof HTMLElement)) return null;
    const entry = target.closest('.position-entry');
    if (entry) {
      const input = entry.querySelector('.index-input');
      if (input instanceof HTMLElement && homeNavVisible(input)) return input;
    }
    const card = target.closest('.book-card');
    if (card) {
      const input = [...card.querySelectorAll('.position-entry .index-input')].find(homeNavVisible);
      if (input instanceof HTMLElement) return input;
    }
    return null;
  }

  function editorNextPositionInput(target, delta) {
    const positions = editorPositionInputs();
    if (!positions.length) return null;
    const anchor = editorPositionInputForControl(target);
    let index = positions.indexOf(anchor);
    if (index < 0) {
      const card = target?.closest?.('.book-card');
      if (card) {
        const cardPositions = positions.filter((input) => input.closest('.book-card') === card);
        if (cardPositions.length) index = positions.indexOf(cardPositions[delta > 0 ? cardPositions.length - 1 : 0]);
      }
    }
    if (index < 0) return delta > 0 ? positions[0] : positions.at(-1);
    return positions[index + delta] || null;
  }

  function editorHorizontalNeighbor(bookCard, target, key) {
    const items = editorBookKeyboardItems(bookCard);
    const index = items.indexOf(target);
    if (index < 0) return null;
    const delta = key === 'ArrowRight' ? 1 : -1;
    return items[index + delta] || null;
  }

  function visibleEditorFooterButtons() {
    return [deleteCardButton, document.getElementById('cancelButton'), document.getElementById('saveGroupButton')]
      .filter((item) => item instanceof HTMLElement && homeNavVisible(item) && !item.hasAttribute('disabled'));
  }

  function editorFooterHorizontalNeighbor(target, key) {
    const items = visibleEditorFooterButtons();
    const index = items.indexOf(target);
    if (index < 0) return null;
    const delta = key === 'ArrowRight' ? 1 : -1;
    return items[index + delta] || null;
  }

  function editorVerticalFooterTarget(target, key) {
    const save = document.getElementById('saveGroupButton');
    const cancel = document.getElementById('cancelButton');
    const deleteButton = homeNavVisible(deleteCardButton) ? deleteCardButton : null;
    if (key === 'ArrowDown') {
      if (target === advancedCardOptionsButton) return deleteButton || cancel || save;
      if (target === save) return cancel || advancedCardOptionsButton;
      if (target === cancel) return advancedCardOptionsButton;
      if (target === deleteButton) return null;
    } else if (key === 'ArrowUp') {
      if (target === advancedCardOptionsButton) return cancel || save;
      if (target === cancel) return save;
      if (target === deleteButton) return advancedCardOptionsButton;
      if (target === save) return advancedCardOptionsButton;
    }
    return null;
  }

  function openNativeSelect(select) {
    try { if (typeof select.showPicker === 'function') { select.showPicker(); return true; } } catch (_) {}
    try { select.focus(); select.click(); return true; } catch (_) { return false; }
  }

  let contentSettingsNumberEditTarget = null;

  function contentSettingsKeyboardItems() {
    return keyboardFocusable(contentSettingsPanel).filter((element) => {
      // Search-result options are controlled by their combobox with
      // aria-activedescendant; they must not become a second focus graph.
      if (element.classList.contains('content-scope-result')) return false;
      // Availability is expressed on wrapper rows/fieldsets with display:none.
      // A child can still report its own computed display as block, so reject
      // hidden ancestors and zero-layout controls explicitly.
      if (element.closest('.is-unavailable, .hidden')) return false;
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && element.getClientRects().length > 0;
    });
  }

  function contentSettingsSelectedModeButton() {
    return contentModeButtons.find((button) =>
      !button.hidden &&
      !button.disabled &&
      button.dataset.mode === selectedContentMode
    ) || contentModeButtons.find((button) => !button.hidden && !button.disabled) || null;
  }

  function focusContentSettingsTarget(element) {
    if (!(element instanceof HTMLElement) || !homeNavVisible(element)) return false;
    if (contentSettingsNumberEditTarget && contentSettingsNumberEditTarget !== element) {
      contentSettingsNumberEditTarget.classList.remove('content-number-keyboard-editing');
      contentSettingsNumberEditTarget = null;
    }
    try { element.focus({ preventScroll: true }); } catch (_) { element.focus(); }
    element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    return document.activeElement === element;
  }

  function contentSettingsModeNeighbor(target, key) {
    if (!contentModeSwitch.contains(target) || !target.matches('[data-mode]')) return null;
    const visibleModes = contentModeButtons.filter((button) => homeNavVisible(button));
    const currentIndex = visibleModes.indexOf(target);
    if (currentIndex < 0) return null;

    // Use physical screen direction rather than DOM/RTL assumptions.
    const targetRect = target.getBoundingClientRect();
    const targetX = targetRect.left + targetRect.width / 2;
    const candidates = visibleModes
      .filter((button) => button !== target)
      .map((button) => {
        const rect = button.getBoundingClientRect();
        return { button, x: rect.left + rect.width / 2 };
      })
      .filter(({ x }) => key === 'ArrowRight' ? x > targetX : x < targetX)
      .sort((a, b) => Math.abs(a.x - targetX) - Math.abs(b.x - targetX));
    return candidates[0]?.button || null;
  }

  function contentSettingsNavigationRows() {
    const items = contentSettingsKeyboardItems();
    const measured = items.map((item) => {
      const rect = item.getBoundingClientRect();
      return {
        item,
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        height: Math.max(1, rect.height)
      };
    }).filter(({ item }) => homeNavVisible(item));

    // Cluster controls by their real rendered Y coordinate. This follows the
    // actual two-column/flex layout rather than DOM order, including wrapped
    // option chips and the one-column responsive layout.
    const rows = [];
    for (const entry of measured.sort((a, b) => a.y - b.y || a.x - b.x)) {
      const tolerance = Math.max(6, Math.min(18, entry.height * 0.45));
      let row = rows.find((candidate) => Math.abs(candidate.y - entry.y) <= tolerance);
      if (!row) {
        row = { y: entry.y, entries: [] };
        rows.push(row);
      }
      row.entries.push(entry);
      row.y = row.entries.reduce((sum, value) => sum + value.y, 0) / row.entries.length;
    }
    rows.sort((a, b) => a.y - b.y);
    rows.forEach((row) => row.entries.sort((a, b) => a.x - b.x));
    return rows;
  }

  function contentSettingsSpatialNeighbor(target, key) {
    const rows = contentSettingsNavigationRows();
    const rowIndex = rows.findIndex((row) => row.entries.some((entry) => entry.item === target));
    if (rowIndex < 0) return null;
    const row = rows[rowIndex];
    const entryIndex = row.entries.findIndex((entry) => entry.item === target);
    const current = row.entries[entryIndex];

    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      // Search modes are a true top-row switch: arrows change the mode.
      if (contentModeSwitch.contains(target) && target.matches('[data-mode]')) {
        return contentSettingsModeNeighbor(target, key);
      }
      const delta = key === 'ArrowRight' ? 1 : -1;
      const sibling = row.entries[entryIndex + delta];
      return sibling?.item || null;
    }

    // ArrowUp from the search-mode row returns to the real query field. The
    // panel stays open, so the query can be edited in the middle of configuring
    // advanced search and ArrowDown can return to the settings.
    if (key === 'ArrowUp' && contentModeSwitch.contains(target)) {
      return contentSearchInput;
    }

    // Vertical movement always goes to the immediately adjacent rendered row,
    // choosing the control whose horizontal centre is closest. This guarantees
    // a stable reversible route through every visible settings row.
    const destinationRow = rows[rowIndex + (key === 'ArrowDown' ? 1 : -1)];
    if (!destinationRow) return null;
    return destinationRow.entries
      .slice()
      .sort((a, b) => Math.abs(a.x - current.x) - Math.abs(b.x - current.x))[0]?.item || null;
  }

  function enterContentSettingsNumberEdit(input) {
    if (!(input instanceof HTMLInputElement) || input.type !== 'number') return false;
    if (contentSettingsNumberEditTarget && contentSettingsNumberEditTarget !== input) {
      contentSettingsNumberEditTarget.classList.remove('content-number-keyboard-editing');
    }
    contentSettingsNumberEditTarget = input;
    input.classList.add('content-number-keyboard-editing');
    return true;
  }

  function leaveContentSettingsNumberEdit(input = contentSettingsNumberEditTarget) {
    if (!(input instanceof HTMLInputElement)) return false;
    input.classList.remove('content-number-keyboard-editing');
    if (contentSettingsNumberEditTarget === input) contentSettingsNumberEditTarget = null;
    return true;
  }

  function stepContentSettingsNumber(input, key) {
    if (!(input instanceof HTMLInputElement) || input.type !== 'number') return false;
    try {
      if (key === 'ArrowUp') input.stepUp();
      else input.stepDown();
    } catch (_) {
      const min = input.min === '' ? -Infinity : Number(input.min);
      const max = input.max === '' ? Infinity : Number(input.max);
      const step = input.step && input.step !== 'any' ? Number(input.step) : 1;
      const current = Number(input.value) || 0;
      input.value = String(Math.min(max, Math.max(min, current + (key === 'ArrowUp' ? step : -step))));
    }
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  function handleContentSettingsArrowNavigation(event, target) {
    if (contentSettingsPanel.classList.contains('hidden') || !contentSettingsPanel.contains(target)) return false;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return false;

    // The scope search owns Up/Down while its result list is open.
    if (target === contentScopeSearch &&
        (event.key === 'ArrowUp' || event.key === 'ArrowDown') &&
        !contentScopeResults.classList.contains('hidden') &&
        contentScopeResults.children.length) {
      return false;
    }

    // Enter puts number fields into an explicit edit mode. In that mode
    // Up/Down change the value. Left/Right leave edit mode and continue to
    // the neighbouring setting, exactly like the rest of the panel.
    if (target instanceof HTMLInputElement &&
        target.type === 'number' &&
        contentSettingsNumberEditTarget === target) {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        event.stopPropagation();
        stepContentSettingsNumber(target, event.key);
        return true;
      }
      leaveContentSettingsNumberEdit(target);
    }

    const isText = (target instanceof HTMLInputElement &&
      !['checkbox', 'radio', 'button', 'submit', 'number'].includes(target.type)) ||
      target instanceof HTMLTextAreaElement;

    // Text fields retain normal caret semantics horizontally.
    if (isText && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) return false;

    const destination = contentSettingsSpatialNeighbor(target, event.key);
    if (!(destination instanceof HTMLElement)) return false;

    event.preventDefault();
    event.stopPropagation();

    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
        contentModeSwitch.contains(target) &&
        destination.matches('[data-mode]')) {
      destination.click();
      // Mode changes may rebuild/hide controls; focus after that synchronous work.
      queueMicrotask(() => focusContentSettingsTarget(
        contentModeButtons.find((button) => button.dataset.mode === selectedContentMode) || destination
      ));
      return true;
    }

    focusContentSettingsTarget(destination);
    return true;
  }

  function closeContentSettingsFromKeyboard() {
    if (contentSettingsPanel.classList.contains('hidden')) return false;
    if (contentSettingsNumberEditTarget) leaveContentSettingsNumberEdit();
    contentSettingsPanel.classList.add('hidden');
    contentSettingsButton.setAttribute('aria-expanded', 'false');
    queueMicrotask(() => {
      try { contentSettingsButton.focus({ preventScroll: true }); } catch (_) { contentSettingsButton.focus(); }
    });
    return true;
  }

  function openAdvancedContentSearchFromKeyboard() {
    if (contentSettingsPanel.classList.contains('hidden')) {
      contentSettingsButton.click();
    }
    const modeButton = contentSettingsSelectedModeButton();
    if (modeButton) queueMicrotask(() => focusContentSettingsTarget(modeButton));
  }

  document.addEventListener('keydown', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement) || event.isComposing) return;

    // Advanced-search keyboard activation/editing.
    if (contentSettingsPanel.contains(target)) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (contentSettingsNumberEditTarget === target) {
          leaveContentSettingsNumberEdit(target);
        } else {
          closeContentSettingsFromKeyboard();
        }
        return;
      }
      if (event.key === 'Enter' && target instanceof HTMLInputElement && target.type === 'number') {
        event.preventDefault();
        event.stopPropagation();
        if (contentSettingsNumberEditTarget === target) leaveContentSettingsNumberEdit(target);
        else enterContentSettingsNumberEdit(target);
        return;
      }
    }

    // Enter on a select opens the native picker instead of requiring a mouse.
    if (event.key === 'Enter' && target instanceof HTMLSelectElement) {
      event.preventDefault();
      openNativeSelect(target);
      return;
    }

    // Treat Right Alt (AltGraph on some Windows/WebView keyboard layouts) the
    // same as Left Alt. This keeps Alt+Enter symmetric on Hebrew/English layouts.
    const altActivation = event.altKey || Boolean(event.getModifierState?.('AltGraph'));

    // Alt+Enter on a home card opens its actions tab/menu. From there the
    // existing Up/Down/Enter menu navigation takes over; Edit opens the editor.
    if (altActivation && event.key === 'Enter') {
      const cardButton = target.closest('.card-shortcut');
      if (cardButton) {
        event.preventDefault();
        const more = cardButton.closest('.card-shortcut-wrap')?.querySelector('.card-more');
        if (more instanceof HTMLButtonElement) more.click();
        return;
      }
      const pluginButton = target.closest('.plugin-shortcut');
      if (pluginButton) {
        event.preventDefault();
        pluginButton.closest('.plugin-shortcut-wrap')?.querySelector('.plugin-more')?.click();
        return;
      }
      if (target === contentSearchInput || target.closest?.('#content-search-form')) {
        event.preventDefault();
        openAdvancedContentSearchFromKeyboard();
        return;
      }
    }

    // Advanced content-search settings are an anchored panel, not a <dialog>.
    // Give them their own full arrow-key navigation before the dialog-only path.
    if (!altActivation && !event.metaKey && !(event.ctrlKey && !event.getModifierState?.('AltGraph')) &&
        contentSettingsPanel.contains(target) &&
        ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) {
      if (handleContentSettingsArrowNavigation(event, target)) return;
    }

    const dialog = target.closest('dialog[open]');
    if (!dialog || altActivation || event.metaKey || (event.ctrlKey && !event.getModifierState?.('AltGraph'))) return;
    if (!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) return;

    // The card editor uses an explicit, reversible keyboard graph. Drag
    // handles are intentionally excluded: keyboard users edit positions and
    // controls; pointer users may drag to reorder.
    if (dialog === cardEditor) {
      const closeButton = document.getElementById('closeDialogButton');
      const parseLinksButton = document.getElementById('parseLinksButton');
      const saveButton = document.getElementById('saveGroupButton');
      const cancelButton = document.getElementById('cancelButton');

      // If the immediately opposite arrow is pressed, return to the exact
      // control we came from. This keeps the graph symmetric even when the
      // responsive layout changes geometry.
      if (useEditorKeyboardReturn(target, event.key)) {
        event.preventDefault();
        return;
      }

      if (event.key === 'ArrowUp' && target === cardName && closeButton instanceof HTMLElement && !closeButton.hasAttribute('disabled')) {
        event.preventDefault();
        rememberEditorKeyboardMove(target, closeButton, event.key, { selectText: false });
        return;
      }
      if (event.key === 'ArrowDown' && target === closeButton) {
        event.preventDefault();
        rememberEditorKeyboardMove(target, cardName, event.key, { selectText: false });
        return;
      }

      // Links textarea -> Add from links -> first page/index field.
      if (event.key === 'ArrowDown' && target === cardLinks && parseLinksButton instanceof HTMLElement && homeNavVisible(parseLinksButton)) {
        event.preventDefault();
        rememberEditorKeyboardMove(target, parseLinksButton, event.key, { selectText: false });
        return;
      }
      if (event.key === 'ArrowUp' && target === parseLinksButton) {
        event.preventDefault();
        rememberEditorKeyboardMove(target, cardLinks, event.key, { selectText: false });
        return;
      }
      if (event.key === 'ArrowDown' && target === parseLinksButton) {
        const firstPosition = firstEditorBookPositionInput();
        const destination = firstPosition || advancedCardOptionsButton;
        if (destination instanceof HTMLElement && homeNavVisible(destination)) {
          event.preventDefault();
          rememberEditorKeyboardMove(target, destination, event.key);
          return;
        }
      }
      const firstPosition = firstEditorBookPositionInput();
      if (event.key === 'ArrowUp' && target === firstPosition && parseLinksButton instanceof HTMLElement && homeNavVisible(parseLinksButton)) {
        event.preventDefault();
        rememberEditorKeyboardMove(target, parseLinksButton, event.key, { selectText: false });
        return;
      }

      const bookCard = target.closest('.book-card');
      if (bookCard instanceof HTMLElement && editorBookKeyboardItems(bookCard).includes(target)) {
        // Vertical arrows mean position navigation only. They move through all
        // position/page inputs in order, then leave the books area for the
        // advanced-options/footer region. They never visit the drag handle.
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          const delta = event.key === 'ArrowDown' ? 1 : -1;
          let destination = editorNextPositionInput(target, delta);
          if (!destination && delta > 0) destination = advancedCardOptionsButton;
          if (!destination && delta < 0) destination = parseLinksButton;
          if (destination instanceof HTMLElement && homeNavVisible(destination)) {
            event.preventDefault();
            rememberEditorKeyboardMove(target, destination, event.key);
            return;
          }
        }

        // Horizontal arrows stay inside this book and traverse all useful
        // controls (position, TOC, mode, reorder buttons, add/remove), never
        // the draggable grip.
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          const destination = editorHorizontalNeighbor(bookCard, target, event.key);
          if (destination) {
            event.preventDefault();
            rememberEditorKeyboardMove(target, destination, event.key);
            return;
          }
        }
      }

      // Last book position goes down to Advanced options; the reverse arrow
      // returns to the exact last book control via the remembered transition.
      if (target === advancedCardOptionsButton) {
        if (event.key === 'ArrowUp') {
          const lastPosition = editorPositionInputs().at(-1) || parseLinksButton;
          if (lastPosition instanceof HTMLElement && homeNavVisible(lastPosition)) {
            event.preventDefault();
            rememberEditorKeyboardMove(target, lastPosition, event.key);
            return;
          }
        }
        if (event.key === 'ArrowDown') {
          const destination = (deleteCardButton instanceof HTMLElement && homeNavVisible(deleteCardButton))
            ? deleteCardButton : (cancelButton instanceof HTMLElement && homeNavVisible(cancelButton) ? cancelButton : saveButton);
          if (destination instanceof HTMLElement) {
            event.preventDefault();
            rememberEditorKeyboardMove(target, destination, event.key, { selectText: false });
            return;
          }
        }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          const destination = saveButton instanceof HTMLElement && homeNavVisible(saveButton) ? saveButton : cancelButton;
          if (destination instanceof HTMLElement) {
            event.preventDefault();
            rememberEditorKeyboardMove(target, destination, event.key, { selectText: false });
            return;
          }
        }
      }

      // Footer: Save/Cancel/Delete are a horizontal reversible row. In
      // addition, Down gives a deterministic path starting at Save so every
      // bottom action and Advanced options are reachable without Tab.
      const footerButtons = visibleEditorFooterButtons();
      if (footerButtons.includes(target)) {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          const destination = editorFooterHorizontalNeighbor(target, event.key);
          if (destination) {
            event.preventDefault();
            rememberEditorKeyboardMove(target, destination, event.key, { selectText: false });
            return;
          }
          // At an outer edge, expose Advanced options instead of trapping the
          // user. The opposite arrow returns exactly to the footer button.
          if (homeNavVisible(advancedCardOptionsButton)) {
            event.preventDefault();
            rememberEditorKeyboardMove(target, advancedCardOptionsButton, event.key, { selectText: false });
            return;
          }
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          const destination = editorVerticalFooterTarget(target, event.key);
          if (destination instanceof HTMLElement && homeNavVisible(destination)) {
            event.preventDefault();
            rememberEditorKeyboardMove(target, destination, event.key, { selectText: false });
            return;
          }
        }
      }
    }

    // Preserve caret movement in text controls on the inline axis. Up/Down
    // remain navigation keys so the whole editor can be operated without Tab.
    const isText = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
    if (isText && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) return;

    const items = keyboardFocusable(dialog);
    if (!items.includes(target)) return;
    const next = spatialNeighbor(items, target, event.key);
    if (!next) return;
    event.preventDefault();
    focusKeyboardTarget(next);
  }, true);

})();
