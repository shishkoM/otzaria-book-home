(() => {
  'use strict';

  const MIN_QUERY_LENGTH = 2;
  const SEARCH_LIMIT = 10;
  const SEARCH_DELAY_MS = 220;
  const PLUGIN_CATALOG_URL = 'https://otzaria.org/api/plugins';
  const PLUGIN_STORE_DEFAULT_IMAGE_URL = 'https://otzaria.org/logo.webp';
  const PLUGIN_ICON_REFRESH_TOKEN = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const PLUGIN_CATALOG_MAX_BYTES = 2 * 1024 * 1024;
  const PLUGIN_CATALOG_CACHE_KEY = 'home_page_plugin_icon_catalog_v1';
  const PLUGIN_ICON_LAST_FULL_REFRESH_KEY = 'home_page_plugin_icon_last_full_refresh_v1';
  const PLUGIN_ICON_FULL_REFRESH_INTERVAL_MS = 10 * 24 * 60 * 60 * 1000;
  const DEFAULT_PLUGIN_ICON = 'assets/fluent-icons/puzzle_piece_24_regular.svg';
  const PLUGIN_IMAGE_MAX_CONCURRENT = 32;
  const PLUGIN_IMAGE_LOAD_TIMEOUT_MS = 6500;
  const pluginImageLoads = new Map();
  const pluginImageQueue = [];
  let pluginImageActiveLoads = 0;
  const CARDS_STORAGE_KEY = 'home_page_cards_v1';
  const CARDS_SCHEMA_VERSION = 2;
  const CARDS_QUARANTINE_KEY = 'home_page_cards_quarantine_v1';
  const CONTENT_SEARCH_SETTINGS_KEY = 'home_page_content_search_settings_v1';
  const CONTENT_SEARCH_HISTORY_KEY = 'home_page_content_search_history_v1';
  const CONTENT_SEARCH_HISTORY_LIMIT = 30;
  const CARD_SEARCH_DELAY_MS = 220;
  const CLOSED_HISTORY_LIMIT = 100;
  const CARD_BOOK_TYPES = new Set(['text', 'pdf', 'epub', 'docx', 'external']);
  const uiLocale = () => window.HomeI18n?.language === 'en' ? 'en-US' : 'he-IL';

  const input = document.getElementById('book-search');
  const form = document.getElementById('search-form');
  const results = document.getElementById('results');
  const status = document.getElementById('search-status');
  const pluginShortcuts = document.getElementById('plugin-shortcuts');
  const pluginsStatus = document.getElementById('plugins-status');
  const closedHistoryList = document.getElementById('closed-history-list');
  const closedHistoryStatus = document.getElementById('closed-history-status');
  const closedHistoryLoadMoreButton = document.getElementById('closed-history-load-more');
  const refreshClosedHistoryButton = document.getElementById('refresh-closed-history');
  const cardShortcuts = document.getElementById('card-shortcuts');
  const cardsStatus = document.getElementById('cards-status');
  const addCardButton = document.getElementById('add-card');
  const addCardWrap = document.querySelector('.add-card-wrap');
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
  let cardsSaveChain = Promise.resolve();
  let cardsFutureStorageBlocked = false;
  let editingCardId = null;
  let editingCardBooks = [];
  let cardSearchTimer = null;
  let cardSearchSequence = 0;
  let editingConflictDefault = 'ask';
  let editingCardLayoutRules = [];
  let draggingEditorBookIndex = null;
  let libraryTreeCache = null;
  let libraryTreePromise = null;
  let libraryTreeSequence = 0;
  let contentSearchSequence = 0;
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
    return [...pluginShortcuts.querySelectorAll('.plugin-shortcut')].filter(homeNavVisible);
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
  const CARD_OPEN_MAX_RETRIES = 2;
  const CARD_OPEN_RETRY_DELAY_MS = 140;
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
  let closedHistoryRenderKey = '';
  let closedHistoryBooks = [];
  let closedHistoryVisibleLimit = 10;
  let pluginSuspended = false;
  let pluginCatalogLoadSequence = 0;
  // Plugin shortcuts/icons are initialized once per home-page WebView lifetime.
  // Merely focusing/resuming the plugin must never rebuild the icon DOM: doing
  // so briefly exposes fallbacks and causes the visible icon flash.
  let pluginShortcutsInitializedThisInstance = false;

  function initializeInstalledPluginShortcutsOnce({ allowNetwork = true } = {}) {
    if (pluginShortcutsInitializedThisInstance) return;
    pluginShortcutsInitializedThisInstance = true;
    void loadInstalledPluginShortcuts({ allowNetwork });
  }
  let grantedPermissions = new Set();
  let cardEditorBaselineSignature = null;
  let unsavedChangesState = false;
  let cardsLoadPromise = null;
  let pendingToolbarBook = null;
  let toolbarActionInProgress = false;
  let activeToolbarCardIndex = -1;
  const activeCardOpenIds = new Set();
  let pendingCardOpenResume = null;
  let cardsDataQuarantined = false;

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


  function navigableOptionButtons(container) {
    return [...container.querySelectorAll('button:not([disabled])')]
      .filter((button) => !button.hidden && button.getAttribute('aria-hidden') !== 'true');
  }

  function syncComboboxActiveOption(inputElement, container, activeIndex, idPrefix) {
    const options = navigableOptionButtons(container);
    const normalizedIndex = options.length && activeIndex >= 0
      ? Math.min(activeIndex, options.length - 1)
      : -1;

    options.forEach((option, index) => {
      if (!option.id) option.id = `${idPrefix}-${index}`;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(index === normalizedIndex));
      option.classList.toggle('keyboard-active', index === normalizedIndex);
    });

    const expanded = options.length > 0 && !container.classList.contains('hidden');
    inputElement.setAttribute('aria-expanded', String(expanded));

    if (normalizedIndex >= 0) {
      const active = options[normalizedIndex];
      inputElement.setAttribute('aria-activedescendant', active.id);
      active.scrollIntoView({ block: 'nearest' });
    } else {
      inputElement.removeAttribute('aria-activedescendant');
    }

    return normalizedIndex;
  }

  function handleComboboxNavigation(event, inputElement, container, activeIndex, idPrefix) {
    if (event.isComposing) return { handled: false, index: activeIndex };
    const options = navigableOptionButtons(container);
    if (!options.length) return { handled: false, index: -1 };

    let nextIndex = activeIndex;
    if (event.key === 'ArrowDown') {
      nextIndex = activeIndex < 0 ? 0 : Math.min(options.length - 1, activeIndex + 1);
    } else if (event.key === 'ArrowUp') {
      nextIndex = activeIndex < 0 ? options.length - 1 : Math.max(0, activeIndex - 1);
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = options.length - 1;
    } else if (event.key === 'Enter' && activeIndex >= 0 && options[activeIndex]) {
      event.preventDefault();
      options[activeIndex].click();
      return { handled: true, index: activeIndex };
    } else if (event.key === 'Escape' && activeIndex >= 0) {
      event.preventDefault();
      nextIndex = -1;
    } else {
      return { handled: false, index: activeIndex };
    }

    event.preventDefault();
    return {
      handled: true,
      index: syncComboboxActiveOption(inputElement, container, nextIndex, idPrefix)
    };
  }

  function readContentSettingsFromForm() {
    return {
      mode: selectedContentMode,
      wordMatchMode: contentSettingElements.wordMatchMode.value,
      wordMatchCount: Math.max(1, Number(contentSettingElements.wordMatchCount.value) || 2),
      proximityScope: contentSettingElements.proximityScope.value,
      distance: Math.max(0, Number(contentSettingElements.distance.value) || 0),
      order: contentSettingElements.order.value,
      grouping: contentSettingElements.grouping.value,
      negativeQuery: contentSettingElements.negativeQuery.value.trim(),
      negativeProximityScope: contentSettingElements.negativeProximityScope.value || 'wordDistance',
      negativeDistance: Math.max(0, Number(contentSettingElements.negativeDistance.value) || 0),
      negativeOptions: { ...contentNegativeGlobalOptions },
      limit: Math.max(1, Number(contentSettingElements.limit.value) || 100),
      includeBookCounts: contentSettingElements.includeBookCounts.checked === true,
      facets: String(contentSettingElements.facets.value || '').trim(),
      anyOrder: contentAnyOrder.checked === true,
      regexEnabled: contentRegexEnabled.checked === true,
      regexCaseSensitive: contentRegexCaseSensitive.checked === true,
      optionsByMode: {
        ...contentOptionsByMode,
        ...(selectedContentMode === 'fuzzy' ? {} : { [selectedContentMode]: readVisibleContentOptions() })
      },
      scope: contentScope
    };
  }

  function readVisibleContentOptions() {
    return Object.fromEntries([...contentWordOptions.querySelectorAll('.content-option-chip')]
      .map((chip) => [chip.dataset.option, chip.getAttribute('aria-pressed') === 'true']));
  }

  function setContentRowState(element, { visible = true, enabled = true } = {}) {
    element.classList.toggle('is-unavailable', !visible);
    element.classList.toggle('is-disabled', visible && !enabled);
    element.querySelectorAll('input, select, button').forEach((control) => { control.disabled = !enabled; });
  }

  function renderContentWordOptions(selected = {}) {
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
        void saveContentSearchSettings();
      });
      contentWordOptions.append(chip);
    }
  }


  function splitSearchWords(query) {
    const folded = String(query || '')
      .normalize('NFKC')
      .replace(/[״“”]/gu, '"')
      .replace(/[׳‘’]/gu, "'")
      .replace(/([\p{L}\p{N}])''(?=[\p{L}\p{N}])/gu, '$1"');
    return folded.match(/[\p{L}\p{N}]+(?:["'][\p{L}\p{N}]+)*(?:')?/gu) || [];
  }

  function makePerWordKey(word, index) { return `${word}_${index}`; }

  function freshPerQuerySide(query) {
    const words = splitSearchWords(query);
    return { query: String(query || '').trim(), words, wordOptions: {}, alternativeWords: {}, customSpacing: {} };
  }

  function ensurePerQueryState() {
    const positiveQuery = contentSearchInput.value.trim();
    const negativeQuery = contentSettingElements.negativeQuery.value.trim();
    if (!contentPerQueryState.positive || contentPerQueryState.positive.query !== positiveQuery) {
      contentPerQueryState.positive = freshPerQuerySide(positiveQuery);
    }
    if (!contentPerQueryState.negative || contentPerQueryState.negative.query !== negativeQuery) {
      contentPerQueryState.negative = freshPerQuerySide(negativeQuery);
    }
    return contentPerQueryState;
  }

  function compactTrueMap(value) {
    return Object.fromEntries(Object.entries(value || {}).filter(([, enabled]) => enabled === true));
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
      altInput.addEventListener('change', () => {
        const values = altInput.value.split(',').map((value) => value.trim()).filter(Boolean).slice(0, 50);
        if (values.length) side.alternativeWords[index] = values;
        else delete side.alternativeWords[index];
      });
      alternatives.append(altInput);
      const optionsWrap = document.createElement('div');
      optionsWrap.className = 'content-word-options';
      renderOptionChips(optionsWrap, side.wordOptions[key] || {}, (option, value) => {
        const current = { ...(side.wordOptions[key] || {}) };
        if (value) current[option] = true; else delete current[option];
        if (Object.keys(current).length) side.wordOptions[key] = current; else delete side.wordOptions[key];
      });
      card.append(title, alternatives, optionsWrap);
      if (index < side.words.length - 1) {
        const spacing = document.createElement('label');
        spacing.textContent = `מרווח ידני בין „${word}” ל„${side.words[index + 1]}”`;
        const spacingInput = document.createElement('input');
        spacingInput.type = 'number'; spacingInput.min = '0'; spacingInput.max = '30';
        spacingInput.value = side.customSpacing[`${index}-${index + 1}`] ?? '';
        spacingInput.placeholder = 'לפי המרווח הכללי';
        spacingInput.addEventListener('change', () => {
          const pair = `${index}-${index + 1}`;
          if (spacingInput.value === '') delete side.customSpacing[pair];
          else side.customSpacing[pair] = String(Math.min(30, Math.max(0, Number(spacingInput.value) || 0)));
        });
        spacing.append(spacingInput);
        card.append(spacing);
      }
      container.append(card);
    });
  }

  function renderExpertSearchEditors() {
    const state = ensurePerQueryState();
    renderPerWordEditor(contentPerWordOptions, state.positive, false);
    renderOptionChips(contentNegativeOptions, contentNegativeGlobalOptions, (option, value) => {
      if (value) contentNegativeGlobalOptions[option] = true; else delete contentNegativeGlobalOptions[option];
      void saveContentSearchSettings();
    });
    renderPerWordEditor(contentNegativePerWordOptions, state.negative, true);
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
    // Per-word advanced controls are useful only when the query contains at
    // least two words. For a single word the global "אפשרויות לכל המילים"
    // controls already represent the same setting without duplicating the UI.
    setContentRowState(contentPerWordFieldset, { visible: advanced && positiveWordCount > 1 });
    setContentRowState(contentNegativeFieldset, { visible: advanced && Boolean(contentSettingElements.negativeQuery.value.trim()) });
    setContentRowState(contentEngineFieldset, { visible: true });
    contentDistanceLabel.textContent = fuzzy ? 'מרחק חיפוש מקורב' : 'מרווח בין מילים';
    const fuzzyMax = Math.max(0, Number(contentSearchCapabilities.fuzzyMaxDistance) || 2);
    contentSettingElements.distance.max = fuzzy ? String(fuzzyMax) : '30';
    if (fuzzy && Number(contentSettingElements.distance.value) > fuzzyMax) contentSettingElements.distance.value = String(fuzzyMax);
    contentSettingElements.limit.max = String(Math.max(1, Number(contentSearchCapabilities.maxLimit) || 500));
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
    if (options) renderContentWordOptions(options);
    if (advanced) renderExpertSearchEditors();
  }

  function normalizeContentScope(scope) {
    const uniqueStrings = (values) => [...new Set((Array.isArray(values) ? values : [])
      .map((value) => String(value).trim()).filter(Boolean))].slice(0, 100);
    const seenBooks = new Set();
    const books = (Array.isArray(scope?.books) ? scope.books : []).filter((book) => {
      if (!book || (!book.bookUid && numericBookId(book.id) === null && !book.bookId && !book.external)) return false;
      const id = numericBookId(book.id);
      const identity = book.bookUid ? `uid:${book.bookUid}` : (id !== null ? `id:${id}:${book.type || ''}:${book.source || ''}` : (book.external ? `ext:${JSON.stringify(book.external)}` : `book:${book.bookId}:${book.type || ''}:${book.source || ''}`));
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
    if (key === 'books') {
      const identity = numericBookId(value.id) !== null ? `id:${numericBookId(value.id)}:${value.type || ''}` : `book:${value.bookId}:${value.type || ''}`;
      if (!contentScope.books.some((book) => (numericBookId(book.id) !== null ? `id:${numericBookId(book.id)}:${book.type || ''}` : `book:${book.bookId}:${book.type || ''}`) === identity)) {
        contentScope.books.push(value);
      }
    } else if (!contentScope[key].includes(value)) contentScope[key].push(value);
    renderContentScope();
    void saveContentSearchSettings();
  }

  function scopedCard() {
    const id = String(contentScope.cardId || '').trim();
    return id ? cards.find((card) => String(card.id) === id) || null : null;
  }

  function renderContentScopeCardOptions() {
    const selected = String(contentScope.cardId || '');
    contentScopeCard.replaceChildren();
    const none = document.createElement('option');
    none.value = '';
    none.textContent = 'ללא סינון לפי כרטיס';
    contentScopeCard.append(none);
    for (const card of cards) {
      const option = document.createElement('option');
      option.value = String(card.id);
      const suffix = card.hiddenFromHome ? ' (מוסתר מדף הבית)' : '';
      option.textContent = card.books.length ? `${card.name}${suffix}` : `${card.name}${suffix} (ללא ספרים)`;
      option.disabled = !card.books.length;
      contentScopeCard.append(option);
    }
    if (selected && cards.some((card) => String(card.id) === selected && card.books.length)) {
      contentScopeCard.value = selected;
    } else {
      contentScope.cardId = '';
      contentScopeCard.value = '';
    }
  }

  function renderContentScope() {
    contentScopeChips.replaceChildren();
    renderContentScopeCardOptions();
    const selectedCard = scopedCard();
    const chips = [
      ...(selectedCard ? [{ label: `כרטיס: ${selectedCard.name}`, remove: () => { contentScope.cardId = ''; } }] : []),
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
      chip.addEventListener('click', () => { chipData.remove(); renderContentScope(); void saveContentSearchSettings(); });
      contentScopeChips.append(chip);
    }
    // "כל התקופות" is the empty era value, therefore it is explicitly no filter.
    contentScopeLabel.textContent = chips.length ? `סינון פעיל (${chips.length})` : 'ללא סינון';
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
      const books = await Promise.all(found.map(enrichBookMetadata));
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
    contentScope = normalizeContentScope(merged.scope);
    merged.wordMatchMode = contentSearchCapabilities.wordMatchModes.includes(merged.wordMatchMode) ? merged.wordMatchMode : (contentSearchCapabilities.wordMatchModes[0] || 'all');
    merged.proximityScope = contentSearchCapabilities.proximityScopes.includes(merged.proximityScope) ? merged.proximityScope : (contentSearchCapabilities.proximityScopes[0] || 'wordDistance');
    merged.negativeProximityScope = contentSearchCapabilities.proximityScopes.includes(merged.negativeProximityScope) ? merged.negativeProximityScope : (contentSearchCapabilities.proximityScopes[0] || 'wordDistance');
    merged.order = contentSearchCapabilities.orders.includes(merged.order) ? merged.order : (contentSearchCapabilities.orders[0] || 'relevance');
    merged.grouping = contentSearchCapabilities.grouping.includes(merged.grouping) ? merged.grouping : (contentSearchCapabilities.grouping[0] || 'none');
    merged.wordMatchCount = Math.min(30, Math.max(1, Number(merged.wordMatchCount) || 2));
    merged.distance = Math.min(selectedContentMode === 'fuzzy' ? contentSearchCapabilities.fuzzyMaxDistance : 30, Math.max(0, Number(merged.distance) || 0));
    merged.negativeDistance = Math.min(30, Math.max(0, Number(merged.negativeDistance) || 0));
    merged.limit = Math.min(contentSearchCapabilities.maxLimit, Math.max(1, Number(merged.limit) || 100));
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
    contentAnyOrder.checked = merged.anyOrder === true;
    contentRegexEnabled.checked = merged.regexEnabled === true;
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

  async function loadContentSearchSettings() {
    try {
      const response = await window.Otzaria.call('storage.get', {
        key: CONTENT_SEARCH_SETTINGS_KEY
      });
      applyContentSettingsToForm(unwrapHostResponse(response));
    } catch {
      applyContentSettingsToForm(defaultContentSearchSettings);
    }
  }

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

  async function loadContentSearchHistory() {
    try {
      const response = await window.Otzaria.call('storage.get', {
        key: CONTENT_SEARCH_HISTORY_KEY
      });
      contentSearchHistory = normalizeContentSearchHistory(unwrapHostResponse(response));
    } catch (error) {
      contentSearchHistory = [];
      console.warn('[home-page] Content search history could not be loaded', error);
    }
    renderContentSearchHistory();
  }

  function saveContentSearchHistory() {
    const snapshot = [...contentSearchHistory];
    contentHistorySaveChain = contentHistorySaveChain.then(async () => {
      try {
        await window.Otzaria.call('storage.set', {
          key: CONTENT_SEARCH_HISTORY_KEY,
          value: { schemaVersion: 1, queries: snapshot }
        });
      } catch (error) {
        console.warn('[home-page] Content search history could not be saved', error);
      }
    });
    return contentHistorySaveChain;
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
        contentSearchClearButton.classList.remove('hidden');
        closeContentSearchHistory();
        void runContentSearch();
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

  function clearContentSearch() {
    contentSearchSequence += 1;
    if (activeContentIterator?.return) {
      try {
        const closing = activeContentIterator.return();
        if (closing?.catch) void closing.catch(() => {});
      } catch {}
    }
    activeContentIterator = null;
    contentSearchEffectiveQuery = '';
    contentSearchBasePayload = null;
    contentSearchInput.value = '';
    contentSearchClearButton.classList.add('hidden');
    contentSearchResults.replaceChildren();
    contentSearchResultKeys.clear();
    resetContentSearchMeta();
    contentSearchResults.classList.add('hidden');
    contentSearchResults.setAttribute('aria-busy', 'false');
    activeContentResultIndex = -1;
    syncComboboxActiveOption(contentSearchInput, contentSearchResults, -1, 'content-result-option');
    contentSearchStatus.textContent = '';
    contentSearchInput.focus();
  }

  async function saveContentSearchSettings() {
    const snapshot = cloneData(readContentSettingsFromForm());
    contentSettingsSaveChain = contentSettingsSaveChain.then(async () => {
      try {
        await window.Otzaria.call('storage.set', {
          key: CONTENT_SEARCH_SETTINGS_KEY,
          value: snapshot
        });
      } catch (error) {
        console.warn('[home-page] Content search settings were not saved', error);
      }
    });
    return contentSettingsSaveChain;
  }

  function contentSearchPayload(query, offset = 0) {
    const settings = readContentSettingsFromForm();
    const payload = {
      query,
      mode: settings.mode,
      order: settings.order,
      grouping: settings.grouping,
      limit: Math.min(contentSearchCapabilities.maxLimit, settings.limit),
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
      if (Object.keys(options).length) payload.options = options;
    } else if (settings.mode === 'advanced') {
      payload.distance = Math.min(30, settings.distance);
      payload.wordMatchMode = settings.wordMatchMode;
      if (settings.wordMatchMode === 'all') payload.proximityScope = settings.proximityScope;
      if (settings.wordMatchMode === 'atLeast') payload.wordMatchCount = settings.wordMatchCount;
      if (Object.keys(options).length) payload.options = options;

      const state = ensurePerQueryState();
      if (state.positive.query === query) {
        const wordOptions = Object.fromEntries(Object.entries(state.positive.wordOptions).map(([key, value]) => [key, compactTrueMap(value)]).filter(([, value]) => Object.keys(value).length));
        if (Object.keys(wordOptions).length) payload.wordOptions = wordOptions;
        if (Object.keys(state.positive.alternativeWords).length) payload.alternativeWords = cloneData(state.positive.alternativeWords);
        if (Object.keys(state.positive.customSpacing).length) payload.customSpacing = { ...state.positive.customSpacing };
      }

      if (settings.negativeQuery) {
        payload.negativeQuery = settings.negativeQuery;
        payload.negativeDistance = Math.min(30, settings.negativeDistance);
        payload.negativeProximityScope = settings.negativeProximityScope;
        const negativeOptions = Object.fromEntries(Object.entries(settings.negativeOptions || {}).filter(([key, value]) => value && (availableContentWordOptions.advanced || []).includes(key)));
        if (Object.keys(negativeOptions).length) payload.negativeOptions = negativeOptions;
        if (state.negative.query === settings.negativeQuery) {
          const negativeWordOptions = Object.fromEntries(Object.entries(state.negative.wordOptions).map(([key, value]) => [key, compactTrueMap(value)]).filter(([, value]) => Object.keys(value).length));
          if (Object.keys(negativeWordOptions).length) payload.negativeWordOptions = negativeWordOptions;
          if (Object.keys(state.negative.alternativeWords).length) payload.negativeAlternativeWords = cloneData(state.negative.alternativeWords);
          if (Object.keys(state.negative.customSpacing).length) payload.negativeCustomSpacing = { ...state.negative.customSpacing };
        }
      }
    }

    const cardScope = settings.scope.cardId
      ? cards.find((card) => String(card.id) === String(settings.scope.cardId))
      : null;
    // A selected card is the complete book scope; do not silently OR it with
    // manual book chips left from an earlier scope.
    const scopeBooks = cardScope ? cardScope.books : settings.scope.books;
    if (scopeBooks.length) {
      const seenScopeBooks = new Set();
      payload.books = scopeBooks.map((book) => {
        // Search the whole book, using the strongest documented search.query identity.
        const id = numericBookId(book.id);
        let scoped;
        if (id !== null) scoped = { id, ...(book.type ? { type: book.type } : {}), ...(book.source ? { source: book.source } : {}) };
        else if (book.bookId) scoped = { bookId: book.bookId, ...(book.type ? { type: book.type } : {}), ...(book.source ? { source: book.source } : {}) };
        else scoped = { title: book.title || '' };
        const key = JSON.stringify(scoped);
        if (seenScopeBooks.has(key)) return null;
        seenScopeBooks.add(key);
        return scoped;
      }).filter((book) => book && (book.id != null || book.bookId || book.title));
    }
    if (settings.scope.authors.length) payload.authors = settings.scope.authors;
    if (settings.scope.categories.length) payload.categories = settings.scope.categories;
    if (settings.scope.eras.length) payload.eras = settings.scope.eras;
    if (settings.scope.baseBooksOnly) payload.baseBooksOnly = true;
    return payload;
  }

  async function openNativeContentSearch() {
    const rawQuery = String(contentSearchInput.value || contentSearchEffectiveQuery || '').trim();
    if (!rawQuery) {
      contentSearchInput.focus();
      contentSearchStatus.textContent = t('יש להזין מילות חיפוש תחילה.');
      return;
    }

    contentNativeSearchButton.disabled = true;
    try {
      // Use the same canonical payload builder as search.query so every
      // configured scope and search option is transferred together.
      await refreshSelectedCardScopeIdentity();
      const current = readContentSettingsFromForm();
      const searchPayload = contentSearchPayload(rawQuery, 0);
      const nativeSettings = { ...cloneData(searchPayload) };
      delete nativeSettings.query;
      delete nativeSettings.offset;
      nativeSettings.limit = Math.min(contentSearchCapabilities.maxLimit, current.limit);
      if (contentAnyOrder.checked) nativeSettings.anyOrder = true;

      // Native Otzaria search understands slash-delimited regular expressions.
      let nativeQuery = rawQuery;
      if (contentRegexEnabled.checked) {
        nativeQuery = `/${rawQuery}/${contentRegexCaseSensitive.checked ? '' : 'i'}`;
      }

      const response = await window.Otzaria.call('reader.openSearchTab', {
        query: nativeQuery,
        autoSearch: true,
        settings: nativeSettings
      });
      if (unwrapHostResponse(response) === false) throw new Error('reader.openSearchTab returned false');
      contentSearchStatus.textContent = 'החיפוש נפתח באוצריא עם הגדרות החיפוש שנבחרו.';
    } catch (error) {
      contentSearchStatus.textContent = t('לא ניתן לפתוח את החיפוש המובנה של אוצריא.');
      console.error('[book-home] Native search handoff failed', error);
    } finally {
      contentNativeSearchButton.disabled = false;
    }
  }

  function resetContentSearchMeta() {
    contentSearchMeta = {
      total: null, groupCount: null, truncated: false,
      limit: 0, offset: 0, facets: [], bookCounts: [], pageResultCount: 0
    };
    contentBookCountsPanel.classList.add('hidden');
    contentBookCountsPanel.open = false;
    contentBookCountsList.replaceChildren();
    contentSearchLoadMore.classList.add('hidden');
    contentSearchLoadMore.disabled = false;
    contentSearchLoadingMore = false;
  }

  function captureContentSearchChunkMeta(chunk, { appendPage = false } = {}) {
    if (!chunk || typeof chunk !== 'object') return;
    if (Number.isFinite(Number(chunk.total))) contentSearchMeta.total = Math.max(0, Math.trunc(Number(chunk.total)));
    if (chunk.groupCount != null && Number.isFinite(Number(chunk.groupCount))) {
      contentSearchMeta.groupCount = Math.max(0, Math.trunc(Number(chunk.groupCount)));
    } else if (!appendPage && chunk.groupCount === null) {
      contentSearchMeta.groupCount = null;
    }
    if (chunk.truncated === true) contentSearchMeta.truncated = true;
    if (Number.isFinite(Number(chunk.limit))) contentSearchMeta.limit = Math.max(1, Math.trunc(Number(chunk.limit)));
    if (Number.isFinite(Number(chunk.offset))) contentSearchMeta.offset = Math.max(0, Math.trunc(Number(chunk.offset)));
    if (Array.isArray(chunk.facets)) contentSearchMeta.facets = [...chunk.facets];
    if (Array.isArray(chunk.bookCounts) && chunk.bookCounts.length) {
      contentSearchMeta.bookCounts = chunk.bookCounts.map((entry) => ({ ...entry }));
    }
    if (Array.isArray(chunk.results)) contentSearchMeta.pageResultCount += chunk.results.length;
  }

  function renderContentBookCounts() {
    const counts = Array.isArray(contentSearchMeta.bookCounts)
      ? contentSearchMeta.bookCounts.filter((entry) => Number(entry?.count) > 0)
      : [];
    contentBookCountsList.replaceChildren();
    if (!counts.length) {
      contentBookCountsPanel.classList.add('hidden');
      return;
    }
    counts.sort((a, b) => Number(b.count) - Number(a.count) ||
      String(a.title || a.bookId || '').localeCompare(String(b.title || b.bookId || ''), 'he'));
    contentBookCountsSummary.textContent = `פירוט לפי ספר (${counts.length})`;
    const fragment = document.createDocumentFragment();
    for (const entry of counts) {
      const row = document.createElement('div');
      row.className = 'content-search-book-count-row';
      const title = document.createElement('span');
      const count = document.createElement('span');
      title.textContent = String(entry.title || entry.bookId || 'ספר');
      count.textContent = Number(entry.count).toLocaleString(uiLocale());
      row.append(title, count);
      fragment.append(row);
    }
    contentBookCountsList.append(fragment);
    contentBookCountsPanel.classList.remove('hidden');
  }

  function contentSearchSummaryText() {
    const shown = contentSearchResultKeys.size;
    const parts = [];
    if (Number.isFinite(contentSearchMeta.total)) {
      parts.push(`נמצאו ${contentSearchMeta.total.toLocaleString(uiLocale())} תוצאות`);
    } else if (shown) {
      parts.push(`הוצגו ${shown.toLocaleString(uiLocale())} תוצאות`);
    }
    if (Number.isFinite(contentSearchMeta.groupCount)) {
      parts.push(`${contentSearchMeta.groupCount.toLocaleString(uiLocale())} קבוצות`);
    }
    if (contentSearchMeta.truncated) {
      parts.push('החיפוש נחתך על ידי המנוע והתוצאות חלקיות');
    }
    return parts.join(' · ');
  }

  function updateContentSearchPagination() {
    const shown = contentSearchResultKeys.size;
    const limit = contentSearchMeta.limit ||
      Math.min(contentSearchCapabilities.maxLimit, readContentSettingsFromForm().limit);
    const offset = contentSearchMeta.offset || 0;
    const effectiveTotal = Number.isFinite(contentSearchMeta.groupCount)
      ? contentSearchMeta.groupCount : contentSearchMeta.total;
    const withinWindow = offset + limit < contentSearchCapabilities.maxResultWindow;
    const hasMore = Number.isFinite(effectiveTotal)
      ? shown < effectiveTotal
      : contentSearchMeta.pageResultCount >= limit;
    const canLoadMore = !contentSearchMeta.truncated && withinWindow && hasMore && shown > 0;
    // Remaining pages are normally loaded automatically. Keep this control hidden;
    // loadMoreContentSearchResults remains as a defensive/manual fallback path.
    contentSearchLoadMore.classList.add('hidden');
    contentSearchLoadMore.disabled = contentSearchLoadingMore || !canLoadMore;
  }

  function renderContentSearchMeta() {
    renderContentBookCounts();
    const summary = contentSearchSummaryText();
    if (summary) contentSearchStatus.textContent = summary;
    updateContentSearchPagination();
  }

  function contentSearchResultKey(result) {
    const id = numericBookId(result?.id);
    const identity = id !== null
      ? `${String(result?.source || '')}:${String(result?.type || '')}:${id}`
      : `${String(result?.source || '')}:${String(result?.type || '')}:${String(result?.bookId || result?.book || '')}`;
    return JSON.stringify([
      identity,
      Math.max(0, Number(result?.index) || 0),
      String(result?.reference || ''),
      String(result?.text || '')
    ]);
  }

  function appendContentResults(found) {
    const fragment = document.createDocumentFragment();
    for (const result of Array.isArray(found) ? found : []) {
      const resultKey = contentSearchResultKey(result);
      if (contentSearchResultKeys.has(resultKey)) continue;
      contentSearchResultKeys.add(resultKey);
      const button = document.createElement('button');
      const title = document.createElement('span');
      const ref = document.createElement('span');
      const meta = document.createElement('span');
      const snippet = document.createElement('span');
      button.type = 'button';
      button.className = 'content-result';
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
        mergedBadge.title = 'מספר ההתאמות שאוחדו לתוצאה זו';
        meta.append(mergedBadge);
      }
      snippet.className = 'content-result-snippet';
      appendHighlightedSearchText(
        snippet,
        stripSearchDisplayMarkup(result.text || ''),
        result.highlightQuery || contentSearchEffectiveQuery || contentSearchInput.value
      );
      button.append(meta, snippet);
      button.addEventListener('click', async () => {
        button.disabled = true;
        const resultSearchPayload = result.openSearchPayload || contentSearchBasePayload;
        const resultSearchQuery = String(
          result.openSearchQuery || resultSearchPayload?.query || contentSearchEffectiveQuery || contentSearchInput.value || ''
        ).trim();
        const payload = {
          index: Math.max(0, Number(result.index) || 0),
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
          // Keep the search/results intact after opening. Otzaria itself owns
          // the search mark inside the reader; the plugin must not add manual marks.
          // when the user returns to the home tab, the original query and settings
          // remain available in the search panel.
          closeContentSearchHistory();
        } catch (error) {
          contentSearchStatus.textContent = 'לא ניתן לפתוח את התוצאה.';
          console.error('[home-page] Content search result could not be opened', error);
        } finally {
          button.disabled = false;
        }
      });
      fragment.append(button);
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

  function appendHighlightedSearchText(container, text, query) {
    container.replaceChildren();
    const words = [...new Set(
      String(query || '')
        .normalize('NFKC')
        .replace(/[״”]/gu, '"')
        .replace(/[׳’]/gu, "'")
        .split(/\s+/)
        .map((word) => word.trim())
        .filter(Boolean)
    )].sort((left, right) => right.length - left.length);
    if (!words.length) {
      container.textContent = text;
      return;
    }
    const pattern = new RegExp(`(${words.map(escapeSearchRegExp).join('|')})`, 'giu');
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



  async function refreshSelectedCardScopeIdentity() {
    const selectedId = String(contentScope.cardId || '').trim();
    if (!selectedId) return;
    const cardIndex = cards.findIndex((card) => String(card.id) === selectedId);
    if (cardIndex < 0 || !cards[cardIndex]?.books?.length) return;
    const before = cards[cardIndex].books;
    const resolved = await resolveCardBooksCanonical(before);
    if (JSON.stringify(resolved) === JSON.stringify(before)) return;
    cards[cardIndex] = { ...cards[cardIndex], books: resolved, updatedAt: new Date().toISOString() };
    renderCards();
    renderContentScope();
    try { await saveCards(); } catch (error) {
      console.warn('[home-page] Canonical card-scope identities could not be persisted', error);
    }
  }

  function flushContentSearchRenderQueue() {
    contentSearchRenderFrame = 0;
    const queued = contentSearchRenderQueue;
    contentSearchRenderQueue = [];
    for (const entry of queued) {
      if (entry.sequence !== contentSearchSequence) continue;
      appendContentResults(entry.results);
    }
    const waiters = contentSearchRenderWaiters;
    contentSearchRenderWaiters = [];
    for (const resolve of waiters) resolve();
  }

  function queueContentSearchResults(results, sequence, searchPayload = contentSearchBasePayload) {
    if (!Array.isArray(results) || !results.length || sequence !== contentSearchSequence) return;
    const snapshot = searchPayload ? cloneData(searchPayload) : null;
    const resultsWithSearchContext = results.map((result) => ({
      ...result,
      ...(snapshot ? { openSearchPayload: snapshot } : {})
    }));
    contentSearchRenderQueue.push({ results: resultsWithSearchContext, sequence });
    if (!contentSearchRenderFrame) {
      contentSearchRenderFrame = requestAnimationFrame(flushContentSearchRenderQueue);
    }
  }

  function waitForContentSearchRender(sequence) {
    if (sequence !== contentSearchSequence) return Promise.resolve();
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

  async function runCorrectedContentSearch(query, sequence) {
    await refreshSelectedCardScopeIdentity();
    if (sequence !== contentSearchSequence) return;
    contentSearchBasePayload = contentSearchPayload(query);
    const iterable = window.Otzaria.call('search.query', contentSearchBasePayload);
    if (!iterable || typeof iterable[Symbol.asyncIterator] !== 'function') {
      throw new Error('search.query stream is unavailable');
    }
    const iterator = iterable[Symbol.asyncIterator]();
    activeContentIterator = iterator;
    while (true) {
      const step = await iterator.next();
      if (step.done || sequence !== contentSearchSequence) break;
      const chunk = step.value || {};
      captureContentSearchChunkMeta(chunk);
      queueContentSearchResults(chunk.results, sequence, contentSearchBasePayload);
    }
    await waitForContentSearchRender(sequence);
    if (sequence === contentSearchSequence) {
      renderContentSearchMeta();
      await autoLoadRemainingContentSearchResults(sequence);
    }
  }

  function uniqueWordPermutations(words) {
    const result = [];
    const used = new Array(words.length).fill(false);
    const current = [];
    const seen = new Set();
    function visit() {
      if (current.length === words.length) {
        const key = current.map((index) => words[index]).join('\u0000');
        if (!seen.has(key)) { seen.add(key); result.push([...current]); }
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

  async function collectSearchQueryPage(payload, sequence) {
    if (sequence !== contentSearchSequence) return [];
    const iterable = window.Otzaria.call('search.query', payload);
    if (!iterable || typeof iterable[Symbol.asyncIterator] !== 'function') {
      throw new Error('search.query stream is unavailable');
    }
    const iterator = iterable[Symbol.asyncIterator]();
    activeContentIterator = iterator;
    const found = [];
    let completed = false;
    try {
      while (sequence === contentSearchSequence) {
        const step = await iterator.next();
        if (step.done) { completed = true; break; }
        if (sequence !== contentSearchSequence) break;
        const chunk = step.value || {};
        if (Array.isArray(chunk.results)) found.push(...chunk.results);
      }
      return sequence === contentSearchSequence ? found : [];
    } finally {
      if (activeContentIterator === iterator) {
        activeContentIterator = null;
        if (!completed && typeof iterator.return === 'function') {
          try { await iterator.return(); } catch {}
        }
      }
    }
  }

  async function runAnyOrderContentSearch(query, sequence) {
    // Use the same Hebrew-aware tokenizer as the per-word advanced-search editor.
    const words = splitSearchWords(query);
    if (words.length < 2) return false;

    const settings = readContentSettingsFromForm();
    if (settings.mode === 'advanced' && settings.wordMatchMode !== 'all') {
      contentSearchStatus.textContent = 'כדי לחפש את כל המילים בכל סדר, בחר „כל המילים” בהתאמת מילים.';
      return true;
    }

    await refreshSelectedCardScopeIdentity();
    if (sequence !== contentSearchSequence) return true;

    const base = contentSearchPayload(query);
    const maxResults = Math.min(500, settings.limit);
    const merged = new Map();

    // The native advanced engine supports anyOrder directly. Prefer it when
    // there are no custom per-pair distances to preserve. This avoids running
    // every permutation and also removes the old four-word ceiling.
    // When customSpacing exists, retain the permutation path: it preserves
    // each explicitly configured adjacent-pair distance and direction.
    const canUseNativeAnyOrder =
      settings.mode === 'advanced' &&
      settings.wordMatchMode === 'all' &&
      !Object.keys(base.customSpacing || {}).length;

    if (canUseNativeAnyOrder) {
      contentSearchStatus.textContent = 'מחפש בכל סדר באמצעות מנוע החיפוש של אוצריא…';
      try {
        const nativePayload = {
          ...cloneData(base),
          anyOrder: true,
          limit: maxResults,
          offset: 0
        };
        const page = await collectSearchQueryPage(nativePayload, sequence);
        if (sequence !== contentSearchSequence) return true;
        for (const result of page) {
          const key = contentSearchResultKey(result);
          if (!merged.has(key)) merged.set(key, { ...result, openSearchQuery: query, openSearchPayload: cloneData(nativePayload) });
          if (merged.size >= maxResults) break;
        }
      } catch (error) {
        // Older host builds may not implement native anyOrder. The existing
        // permutation route below remains the compatibility fallback.
        console.debug('[home-page] Native anyOrder search unavailable; using permutation fallback', error);
      }
    }

    if (sequence !== contentSearchSequence) return true;

    // Fall back only when native anyOrder is unavailable or returns no hits.
    // This path also handles fuzzy/exact modes and custom per-pair spacing.
    if (!merged.size) {
      if (words.length > 4) {
        contentSearchStatus.textContent = canUseNativeAnyOrder
          ? 'מנוע החיפוש לא החזיר תוצאות בחיפוש בכל סדר; שיטת הגיבוי תומכת בעד ארבע מילים.'
          : 'חיפוש בכל סדר עם מרווחים מותאמים נתמך כרגע עד ארבע מילים.';
        return true;
      }
      const permutations = uniqueWordPermutations(words);
      contentSearchStatus.textContent = `מחפש בכל סדרי המילים (${permutations.length} אפשרויות)…`;
      for (const order of permutations) {
        if (sequence !== contentSearchSequence || merged.size >= maxResults) break;
        const payload = remapPermutationPayload(base, words, order);
        payload.limit = maxResults;
        payload.offset = 0;
        const page = await collectSearchQueryPage(payload, sequence);
        for (const result of page) {
          const key = contentSearchResultKey(result);
          if (!merged.has(key)) merged.set(key, { ...result, openSearchQuery: payload.query, openSearchPayload: cloneData(payload) });
          if (merged.size >= maxResults) break;
        }
      }
    }

    if (sequence !== contentSearchSequence) return true;
    const found = [...merged.values()];
    appendContentResults(found);
    contentSearchMeta.total = found.length;
    contentSearchMeta.limit = found.length;
    contentSearchMeta.offset = 0;
    contentSearchMeta.pageResultCount = found.length;
    contentSearchMeta.truncated = found.length >= maxResults;
    contentSearchLoadMore.classList.add('hidden');
    contentSearchStatus.textContent = found.length
      ? `נמצאו ${found.length.toLocaleString(uiLocale())} תוצאות בחיפוש בכל סדרי המילים${contentSearchMeta.truncated ? ' (הוצגה המכסה שהוגדרה)' : ''}.`
      : 'לא נמצאו תוצאות בכל סדרי המילים.';
    return true;
  }

  function regexCandidateWords(pattern) {
    // Strip escaped regex tokens and character classes before extracting
    // literal words. At least one literal anchor is required to keep the
    // indexed candidate search bounded and responsive.
    const withoutClasses = pattern.replace(/\\.|\[[^\]]*\]/gu, ' ');
    const words = withoutClasses.match(/[א-תA-Za-z0-9]{2,}/gu) || [];
    const ignored = new Set(['bd', 'd', 's', 'w', 'p', 'k', 't', 'r', 'n', 'f', 'v', 'x', 'u']);
    return [...new Set(words.filter((word) => !ignored.has(word.toLowerCase())))].sort((a, b) => b.length - a.length);
  }

  async function runRegexFullScanInSelectedBooks(query, regex, settings, sequence) {
    const selectedCard = settings.scope.cardId
      ? cards.find((card) => String(card.id) === String(settings.scope.cardId))
      : null;
    const selectedBooks = selectedCard ? selectedCard.books : settings.scope.books;
    if (!Array.isArray(selectedBooks) || !selectedBooks.length) return null;

    const found = [];
    const maxResults = Math.min(500, settings.limit);
    const maxCharsPerBook = 20 * 1024 * 1024;
    contentSearchStatus.textContent = `סורק את ${selectedBooks.length} הספרים שנבחרו לפי הביטוי הרגולרי…`;
    for (const book of selectedBooks) {
      if (sequence !== contentSearchSequence || found.length >= maxResults) break;
      const identity = {
        ...(book.bookUid ? { bookUid: String(book.bookUid) } : {}),
        ...(numericBookId(book.id) !== null ? { id: numericBookId(book.id) } : {}),
        ...(book.bookId ? { bookId: String(book.bookId) } : {}),
        ...(!book.bookId && book.title ? { title: String(book.title) } : {}),
        ...(book.type ? { type: book.type } : {}),
        ...(book.source ? { source: book.source } : {})
      };
      if (!identity.bookUid && identity.id == null && !identity.bookId) continue;
      let fullText = '';
      for (let offset = 0; offset < maxCharsPerBook; offset += 5000) {
        if (sequence !== contentSearchSequence) return found;
        const response = await window.Otzaria.call('library.getBookContent', {
          ...identity,
          offset,
          limit: 5000
        });
        const chunk = unwrapHostResponse(response);
        if (typeof chunk !== 'string') throw new Error('library.getBookContent did not return text');
        fullText += chunk;
        if (chunk.length < 5000) break;
      }
      regex.lastIndex = 0;
      let match;
      while ((match = regex.exec(fullText)) && found.length < maxResults) {
        const start = match.index;
        const before = fullText.slice(0, start);
        const lineIndex = (before.match(/\n/g) || []).length;
        const lineStart = fullText.lastIndexOf('\n', start - 1) + 1;
        const lineEndIndex = fullText.indexOf('\n', start);
        const lineEnd = lineEndIndex < 0 ? fullText.length : lineEndIndex;
        const line = fullText.slice(lineStart, lineEnd).trim();
        const displayMatch = String(match[0] || '').slice(0, 120);
        found.push({
          ...identity,
          book: String(book.title || book.bookId || 'ספר'),
          bookId: String(book.bookId || book.title || ''),
          reference: `שורה ${lineIndex + 1}`,
          index: lineIndex,
          text: line.slice(0, 700),
          highlightQuery: displayMatch,
          openSearchQuery: displayMatch
        });
        if (match[0] === '') regex.lastIndex += 1;
      }
    }
    return found;
  }

  async function runRegexContentSearch(query, sequence) {
    let regex;
    const settings = readContentSettingsFromForm();
    const flags = `${settings.regexCaseSensitive ? '' : 'i'}u`;
    try {
      regex = new RegExp(query, flags);
    } catch (error) {
      contentSearchStatus.textContent = `ביטוי רגולרי לא תקין: ${error.message}`;
      return true;
    }
    const anchors = regexCandidateWords(query);
    if (!anchors.length) {
      try {
        const scanned = await runRegexFullScanInSelectedBooks(query, new RegExp(query, `${flags}g`), settings, sequence);
        if (scanned === null) {
          contentSearchStatus.textContent = 'לביטוי Regex שאין בו מילה מילולית, בחר ספרים או כרטיס בסינון החיפוש כדי לבצע סריקה מלאה.';
          return true;
        }
        if (sequence !== contentSearchSequence) return true;
        appendContentResults(scanned);
        contentSearchMeta.total = scanned.length;
        contentSearchMeta.limit = scanned.length;
        contentSearchMeta.offset = 0;
        contentSearchMeta.pageResultCount = scanned.length;
        contentSearchMeta.truncated = scanned.length >= Math.min(500, settings.limit);
        contentSearchLoadMore.classList.add('hidden');
        contentSearchStatus.textContent = scanned.length
          ? `נמצאו ${scanned.length.toLocaleString(uiLocale())} התאמות Regex בספרים שנבחרו.`
          : 'לא נמצאו התאמות Regex בספרים שנבחרו.';
      } catch (error) {
        contentSearchStatus.textContent = 'סריקת Regex בספרים שנבחרו נכשלה.';
        console.error('[book-home] Selected-book Regex scan failed', error);
      }
      return true;
    }
    const base = contentSearchPayload(query);
    base.query = anchors.join(' ');
    base.grouping = 'none';
    base.mode = 'advanced';
    base.wordMatchMode = 'anyWord';
    base.distance = 0;
    base.options = { 'חלק ממילה': true };
    delete base.proximityScope;
    delete base.wordMatchCount;
    for (const key of ['options', 'wordOptions', 'alternativeWords', 'customSpacing', 'negativeQuery', 'negativeDistance', 'negativeProximityScope', 'negativeOptions', 'negativeWordOptions', 'negativeAlternativeWords', 'negativeCustomSpacing']) delete base[key];
    const limit = Math.min(500, settings.limit);
    base.grouping = 'none';
    contentSearchBasePayload = cloneData(base);
    const maxCandidates = 10000;
    const matches = new Map();
    let offset = 0;
    contentSearchStatus.textContent = `מחפש מועמדים לביטוי הרגולרי לפי: ${anchors.join(' או ')}…`;
    while (offset < maxCandidates && sequence === contentSearchSequence && matches.size < limit) {
      const pageLimit = Math.min(500, maxCandidates - offset);
      const page = await collectSearchQueryPage({ ...base, limit: pageLimit, offset }, sequence);
      for (const result of page) {
        const sourceText = stripSearchDisplayMarkup(result.text || '');
        regex.lastIndex = 0;
        if (!regex.test(sourceText)) continue;
        const globalRegex = new RegExp(query, `${flags}g`);
        const match = globalRegex.exec(sourceText);
        const key = contentSearchResultKey(result);
        if (!matches.has(key)) matches.set(key, {
          ...result,
          highlightQuery: match?.[0] || anchors[0],
          openSearchQuery: match?.[0] || anchors[0]
        });
        if (matches.size >= limit) break;
      }
      if (page.length < pageLimit) break;
      offset += pageLimit;
    }
    if (sequence !== contentSearchSequence) return true;
    const found = [...matches.values()];
    appendContentResults(found);
    contentSearchMeta.total = found.length;
    contentSearchMeta.limit = found.length;
    contentSearchMeta.offset = 0;
    contentSearchMeta.pageResultCount = found.length;
    contentSearchMeta.truncated = offset >= maxCandidates || found.length >= limit;
    contentSearchLoadMore.classList.add('hidden');
    contentSearchStatus.textContent = found.length
      ? `נמצאו ${found.length.toLocaleString(uiLocale())} התאמות Regex${contentSearchMeta.truncated ? ' (ייתכן שיש התאמות נוספות)' : ''}.`
      : 'לא נמצאו התאמות Regex במועמדים שאותרו.';
    return true;
  }

  async function runContentSearch() {
    const query = contentSearchInput.value.trim();
    const sequence = ++contentSearchSequence;
    contentSearchEffectiveQuery = query;
    contentSearchBasePayload = null;
    if (activeContentIterator?.return) {
      try { await activeContentIterator.return(); } catch {}
    }
    activeContentIterator = null;
    resetContentSearchRenderQueue();
    contentSearchResults.replaceChildren();
    contentSearchResultKeys.clear();
    resetContentSearchMeta();
    activeContentResultIndex = -1;
    contentSearchResults.classList.add('hidden');
    contentSearchInput.setAttribute('aria-expanded', 'false');
    contentSearchInput.removeAttribute('aria-activedescendant');
    contentSearchResults.setAttribute('aria-busy', 'true');
    if (!query) {
      contentSearchResults.setAttribute('aria-busy', 'false');
      contentSearchStatus.textContent = '';
      return;
    }
    rememberContentSearch(query);
    contentSearchStatus.textContent = 'מחפש בתוכן הספרים…';
    void saveContentSearchSettings();
    try {
      if (contentRegexEnabled.checked) {
        await runRegexContentSearch(query, sequence);
        return;
      }
      if (contentAnyOrder.checked) {
        const handled = await runAnyOrderContentSearch(query, sequence);
        if (handled) return;
      }
      await refreshSelectedCardScopeIdentity();
      if (sequence !== contentSearchSequence) return;
      contentSearchBasePayload = contentSearchPayload(query);
      const iterable = window.Otzaria.call('search.query', contentSearchBasePayload);
      if (!iterable || typeof iterable[Symbol.asyncIterator] !== 'function') {
        throw new Error('search.query stream is unavailable');
      }
      const iterator = iterable[Symbol.asyncIterator]();
      activeContentIterator = iterator;
      while (true) {
        const step = await iterator.next();
        if (step.done || sequence !== contentSearchSequence) break;
        const chunk = step.value || {};
        captureContentSearchChunkMeta(chunk);
        queueContentSearchResults(chunk.results, sequence, contentSearchBasePayload);
      }
      await waitForContentSearchRender(sequence);
      if (sequence !== contentSearchSequence) return;
      renderContentSearchMeta();
      await autoLoadRemainingContentSearchResults(sequence);
      if (sequence !== contentSearchSequence) return;
      // Keyboard-layout correction is intentionally a fallback: never replace a real English search.
      if (!contentSearchResults.children.length) {
        const correctedQuery = englishKeyboardToHebrew(query);
        if (correctedQuery && correctedQuery !== query) {
          try {
            contentSearchEffectiveQuery = correctedQuery;
            resetContentSearchMeta();
            await runCorrectedContentSearch(correctedQuery, sequence);
            if (sequence !== contentSearchSequence) return;
            if (contentSearchResults.children.length) {
              const correctedSummary = contentSearchSummaryText();
              contentSearchStatus.textContent = correctedSummary
                ? `לא נמצאו תוצאות לפי ההקלדה המקורית; נמצאו לפי „${correctedQuery}”. · ${correctedSummary}`
                : `לא נמצאו תוצאות לפי ההקלדה המקורית; נמצאו תוצאות לפי „${correctedQuery}”.`;
              return;
            }
          } catch (correctedError) {
            console.warn('[home-page] Keyboard-layout correction content search failed', correctedError);
          }
        }
      }
      if (!contentSearchResults.children.length) {
        contentSearchStatus.textContent = 'לא נמצאו תוצאות בתוכן הספרים.';
      } else {
        renderContentSearchMeta();
      }
    } catch (error) {
      if (sequence !== contentSearchSequence) return;
      const partialCount = contentSearchResults.children.length;
      if (partialCount) {
        contentSearchStatus.textContent =
          `הוצגו ${partialCount} תוצאות חלקיות; החיפוש הופסק לפני השלמתו.`;
        console.warn('[home-page] Advanced content search stopped after partial results', error);
        return;
      }
      contentSearchStatus.textContent =
        'החיפוש נכשל. התוסף דורש את מנוע החיפוש העדכני של אוצריא.';
      console.error('[home-page] search.query failed', error);
      return;
    } finally {
      if (sequence === contentSearchSequence) {
        activeContentIterator = null;
        contentSearchResults.setAttribute('aria-busy', 'false');
      }
    }
  }

  async function autoLoadRemainingContentSearchResults(sequence) {
    // search.query is windowed by the host. Continue requesting pages until every
    // available result in maxResultWindow has been consumed. Rendering remains
    // requestAnimationFrame-based so stream consumption stays fast.
    let safetyPages = 0;
    while (sequence === contentSearchSequence && !contentSearchMeta.truncated) {
      const limit = contentSearchMeta.limit ||
        Math.min(contentSearchCapabilities.maxLimit, readContentSettingsFromForm().limit);
      const offset = contentSearchMeta.offset || 0;
      const effectiveTotal = Number.isFinite(contentSearchMeta.groupCount)
        ? contentSearchMeta.groupCount : contentSearchMeta.total;
      const nextOffset = offset + limit;
      if (nextOffset >= contentSearchCapabilities.maxResultWindow) break;
      if (Number.isFinite(effectiveTotal) && nextOffset >= effectiveTotal) break;
      if (!Number.isFinite(effectiveTotal) && contentSearchMeta.pageResultCount < limit) break;
      if (!contentSearchBasePayload || safetyPages >= contentSearchCapabilities.maxResultWindow) break;

      contentSearchMeta.pageResultCount = 0;
      const pagePayload = {
        ...cloneData(contentSearchBasePayload),
        query: String(contentSearchEffectiveQuery || contentSearchInput.value || '').trim(),
        offset: nextOffset
      };
      const iterable = window.Otzaria.call('search.query', pagePayload);
      if (!iterable || typeof iterable[Symbol.asyncIterator] !== 'function') {
        throw new Error('search.query stream is unavailable');
      }
      const iterator = iterable[Symbol.asyncIterator]();
      activeContentIterator = iterator;
      while (true) {
        const step = await iterator.next();
        if (step.done || sequence !== contentSearchSequence) break;
        const chunk = step.value || {};
        captureContentSearchChunkMeta(chunk, { appendPage: true });
        queueContentSearchResults(chunk.results, sequence, pagePayload);
      }
      await waitForContentSearchRender(sequence);
      safetyPages += 1;
      if (contentSearchMeta.pageResultCount === 0) break;
    }
    if (sequence === contentSearchSequence) renderContentSearchMeta();
  }

  async function loadMoreContentSearchResults() {
    if (contentSearchLoadingMore || contentSearchMeta.truncated) return;
    const query = String(contentSearchEffectiveQuery || contentSearchInput.value || '').trim();
    if (!query) return;
    const sequence = contentSearchSequence;
    const limit = contentSearchMeta.limit ||
      Math.min(contentSearchCapabilities.maxLimit, readContentSettingsFromForm().limit);
    const nextOffset = (contentSearchMeta.offset || 0) + limit;
    if (nextOffset + limit > contentSearchCapabilities.maxResultWindow) return;

    contentSearchLoadingMore = true;
    contentSearchLoadMore.disabled = true;
    contentSearchMeta.pageResultCount = 0;
    try {
      if (!contentSearchBasePayload) return;
      const pagePayload = { ...cloneData(contentSearchBasePayload), query, offset: nextOffset };
      const iterable = window.Otzaria.call('search.query', pagePayload);
      if (!iterable || typeof iterable[Symbol.asyncIterator] !== 'function') {
        throw new Error('search.query stream is unavailable');
      }
      const iterator = iterable[Symbol.asyncIterator]();
      activeContentIterator = iterator;
      while (true) {
        const step = await iterator.next();
        if (step.done || sequence !== contentSearchSequence) break;
        const chunk = step.value || {};
        captureContentSearchChunkMeta(chunk, { appendPage: true });
        queueContentSearchResults(chunk.results, sequence, contentSearchBasePayload);
      }
      await waitForContentSearchRender(sequence);
      if (sequence !== contentSearchSequence) return;
      renderContentSearchMeta();
    } catch (error) {
      const summary = contentSearchSummaryText();
      contentSearchStatus.textContent = summary
        ? `${summary} · טעינת תוצאות נוספות נכשלה.`
        : 'טעינת תוצאות נוספות נכשלה.';
      console.warn('[home-page] Loading additional content-search results failed', error);
    } finally {
      if (sequence === contentSearchSequence) {
        activeContentIterator = null;
        contentSearchLoadingMore = false;
        updateContentSearchPagination();
      }
    }
  }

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

  const HOST_RETRY_DELAYS_MS = Object.freeze([80, 220, 500]);

  async function callHostWithRetry(method, params = {}, { retries = 2 } = {}) {
    let lastError = null;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        return unwrapHostResponse(await window.Otzaria.call(method, params));
      } catch (error) {
        lastError = error;
        const details = hostErrorDetails(error);
        const retryable = details.retryable ||
          details.code === 'error.rate_limited' ||
          details.code === 'error.timeout';
        if (!retryable || attempt >= retries) throw error;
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
    const uid = String(book?.bookUid || '').trim();
    if (uid) return { bookUid: uid };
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
    if (bookId) {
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

  async function resolveCardBooksCanonical(books) {
    const input = Array.isArray(books) ? books : [];
    const resolved = [...input];
    const confirmed = new Array(input.length).fill(false);
    const resolvable = input.map((book, index) => ({ index, identity: bookResolutionIdentity(book) }))
      .filter((item) => item.identity);

    for (let start = 0; start < resolvable.length; start += CARD_RESOLVE_BATCH_SIZE) {
      const chunk = resolvable.slice(start, start + CARD_RESOLVE_BATCH_SIZE);
      try {
        const response = await window.Otzaria.call('library.resolveBooks', {
          items: chunk.map((item) => item.identity)
        });
        const data = unwrapHostResponse(response);
        if (!Array.isArray(data)) continue;
        data.forEach((canonical, offset) => {
          const target = chunk[offset];
          if (!target || !canonical) return;
          resolved[target.index] = mergeCanonicalBookIdentity(resolved[target.index], canonical);
          confirmed[target.index] = true;
        });
      } catch (error) {
        logCardEvent('warn', 'resolveBooks.failed', hostErrorDetails(error));
      }
    }

    // bookUid can become stale in the rare rename+large-edit edge case. Only
    // fall back by title for identities that resolveBooks could not confirm,
    // and only when the title match is exact and unique.
    for (let index = 0; index < resolved.length; index += 1) {
      if (confirmed[index]) continue;
      const book = resolved[index];
      const title = String(book?.title || book?.bookId || '').trim();
      if (!title) continue;
      try {
        const response = await window.Otzaria.call('library.findBooks', { query: title, limit: 10 });
        const matches = normalizeBooks(unwrapHostResponse(response)).filter((candidate) => {
          const candidateTitle = String(candidate?.title || '').trim();
          const candidateBookId = String(candidate?.bookId || '').trim();
          const currentBookId = String(book?.bookId || '').trim();
          const exactName = candidateTitle === title || candidateBookId === title ||
            (currentBookId && candidateBookId === currentBookId);
          const compatibleType = !book?.type || !candidate?.type || String(candidate.type) === String(book.type);
          const compatibleSource = !book?.source || !candidate?.source || String(candidate.source) === String(book.source);
          return exactName && compatibleType && compatibleSource;
        });
        if (matches.length === 1) {
          resolved[index] = mergeCanonicalBookIdentity(book, matches[0]);
          confirmed[index] = true;
        }
      } catch (error) {
        logCardEvent('warn', 'titleFallback.failed', { title, ...hostErrorDetails(error) });
      }
    }
    return resolved;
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
    const minimumIndex = 0;
    const initialIndex = Number.isFinite(Number(book.index ?? book.currentIndex))
      ? Math.max(minimumIndex, Math.trunc(Number(book.index ?? book.currentIndex)))
      : minimumIndex;
    const positions = (Array.isArray(book.positions) ? book.positions : [{ index: initialIndex }])
      .slice(0, CARD_MAX_POSITIONS_PER_BOOK)
      .map((position) => ({
        index: Math.max(minimumIndex, Math.trunc(Number(position?.index) || minimumIndex)),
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
    if (!Array.isArray(value) || bookCount < 2) return [];
    const rules = [];
    const seen = new Set();
    for (const raw of value.slice(0, 100)) {
      if (!raw || typeof raw !== 'object') continue;
      const mode = raw.mode === 'side' ? 'side' : 'large';
      const indexes = Array.isArray(raw.bookIndexes)
        ? [...new Set(raw.bookIndexes.map((i) => Math.trunc(Number(i)))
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

  function sanitizeCard(value) {
    if (!value || typeof value !== 'object') return null;
    const name = String(value.name || '').trim();
    if (!name || name.length > 80) return null;
    const books = (Array.isArray(value.books) ? value.books : [])
      .slice(0, CARD_MAX_BOOKS).map(sanitizeCardBook).filter(Boolean);
    const layoutRules = sanitizeCardLayoutRules(value.layoutRules, books.length);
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
    const card = sanitizeCard({ ...value, books: sanitizedBooks });
    return {
      card,
      invalidBooks: rawBooks.length - sanitizedBooks.length,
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

  function makeCardsStorageEnvelope(snapshot = cards) {
    return {
      schemaVersion: CARDS_SCHEMA_VERSION,
      updatedAt: new Date().toISOString(),
      cards: snapshot
    };
  }

  async function loadCards() {
    const candidates = [];
    let sdkReadFailed = false;
    let localReadFailed = false;

    try {
      const response = await window.Otzaria.call('storage.get', { key: CARDS_STORAGE_KEY });
      const candidate = parseCardsStorageCandidate(unwrapHostResponse(response), 'sdk');
      if (candidate) candidates.push(candidate);
    } catch (error) {
      sdkReadFailed = true;
      console.warn('[home-page] Primary card storage could not be read', error);
    }

    try {
      const raw = localStorage.getItem(CARDS_STORAGE_KEY);
      if (raw != null) {
        const candidate = parseCardsStorageCandidate(JSON.parse(raw), 'local');
        if (candidate) candidates.push(candidate);
      }
    } catch (error) {
      localReadFailed = true;
      console.warn('[home-page] Local card backup is corrupt or unavailable', error);
    }

    if (candidates.some((candidate) => candidate.schemaVersion > CARDS_SCHEMA_VERSION)) {
      cardsFutureStorageBlocked = true;
      cards = [];
      cardsStatus.textContent = 'נתוני הכרטיסים נוצרו בגרסה חדשה יותר. יש לעדכן את התוסף כדי למנוע פגיעה בנתונים.';
      renderCards();
      return;
    }

    candidates.sort((left, right) =>
      right.updatedAt - left.updatedAt || (left.source === 'sdk' ? -1 : 1)
    );
    const selected = candidates[0] || {
      source: 'empty',
      cards: [],
      schemaVersion: CARDS_SCHEMA_VERSION,
      updatedAt: 0
    };

    cardsFutureStorageBlocked = false;
    const cardDiagnostics = selected.cards.map(sanitizeCardWithDiagnostics);
    const invalidCardCount = cardDiagnostics.filter((item) => !item.card).length;
    const invalidBookCount = cardDiagnostics.reduce((sum, item) => sum + item.invalidBooks + item.truncatedBooks, 0);
    cardsDataQuarantined = invalidCardCount > 0 || invalidBookCount > 0;
    cards = cardDiagnostics.map((item) => item.card).filter(Boolean);
    renderCards();
    if (cardsDataQuarantined) {
      const quarantineSnapshot = {
        schemaVersion: selected.schemaVersion,
        source: selected.source,
        capturedAt: new Date().toISOString(),
        cards: selected.cards
      };
      try {
        if (localStorage.getItem(CARDS_QUARANTINE_KEY) == null) {
          localStorage.setItem(CARDS_QUARANTINE_KEY, JSON.stringify(quarantineSnapshot));
        }
      } catch (error) {
        logCardEvent('warn', 'storage.quarantineBackupFailed', hostErrorDetails(error));
      }
      cardsStatus.textContent = `נטענו הנתונים התקינים; ${invalidCardCount + invalidBookCount} פריטים פגומים גובו ולא נכתבו אוטומטית מחדש.`;
      logCardEvent('warn', 'storage.quarantine', { invalidCardCount, invalidBookCount, source: selected.source });
    }

    if (!candidates.length) {
      if (sdkReadFailed && localReadFailed) {
        cardsStatus.textContent = 'לא ניתן לטעון כעת את הכרטיסים.';
      }
      return;
    }

    const sanitizedChanged = JSON.stringify(cards) !== JSON.stringify(selected.cards);
    const storesDiffer = candidates.length > 1 && candidates.some((candidate) =>
      candidate.updatedAt !== selected.updatedAt ||
      JSON.stringify(candidate.cards) !== JSON.stringify(selected.cards)
    );
    const needsRepair = sanitizedChanged || storesDiffer || sdkReadFailed || localReadFailed ||
      candidates.length < 2 || selected.schemaVersion !== CARDS_SCHEMA_VERSION;

    if (needsRepair && !cardsDataQuarantined) {
      try {
        const repairResult = await saveCards();
        if (sdkReadFailed || localReadFailed || storesDiffer) {
          cardsStatus.textContent = repairResult.sdkSaved && repairResult.localSaved
            ? 'הכרטיסים שוחזרו מהעותק התקין וסונכרנו מחדש.'
            : 'הכרטיסים נטענו מהעותק התקין; אחד ממקומות השמירה עדיין אינו זמין.';
        }
      } catch (error) {
        console.warn('[home-page] Card storage repair could not be completed', error);
      }
    }
  }

  function saveCards() {
    if (cardsFutureStorageBlocked) {
      return Promise.reject(new Error('Card storage write blocked: newer schema detected'));
    }
    const snapshot = cloneData(cards);
    cardsSaveChain = cardsSaveChain.catch(() => {}).then(async () => {
      const envelope = makeCardsStorageEnvelope(snapshot);
      let localError = null;
      let sdkError = null;

      try {
        localStorage.setItem(CARDS_STORAGE_KEY, JSON.stringify(envelope));
      } catch (error) {
        localError = error;
        console.warn('[home-page] Local card backup failed', error);
      }

      try {
        const response = await window.Otzaria.call('storage.set', {
          key: CARDS_STORAGE_KEY,
          value: envelope
        });
        unwrapHostResponse(response);
      } catch (error) {
        sdkError = error;
        console.warn('[home-page] Primary card storage failed', error);
      }

      if (sdkError && localError) {
        throw new Error('Card save failed in both primary and local storage');
      }
      return { sdkSaved: !sdkError, localSaved: !localError };
    });
    return cardsSaveChain;
  }

  function cardNameWords(name) {
    return String(name || '').trim().split(/\s+/).map((word) =>
      Array.from(word).filter((character) => /[\p{L}\p{N}]/u.test(character))
    ).filter((letters) => letters.length);
  }

  function cardInitial(name) {
    const words = cardNameWords(name);
    const firstLetter = words[0]?.[0] || 'כ';
    const hasFirstLetterCollision = cards.filter((card) =>
      (cardNameWords(card.name)[0]?.[0] || 'כ') === firstLetter
    ).length > 1;
    if (!hasFirstLetterCollision) return firstLetter;
    if (words.length > 1) return `${firstLetter}${words[1][0]}`;
    return `${firstLetter}${words[0]?.[1] || ''}`;
  }

  function createCardShortcut(card) {
    const wrapper = document.createElement('div');
    const button = document.createElement('button');
    const more = document.createElement('button');
    const circle = document.createElement('span');
    const name = document.createElement('span');
    wrapper.className = 'card-shortcut-wrap';
    button.type = 'button';
    button.className = 'card-shortcut';
    button.title = `${card.name} · לחיצה כפולה לעריכה`;
    button.setAttribute('aria-label', `פתח את הכרטיס ${card.name}`);
    circle.className = 'card-circle';
    circle.textContent = cardInitial(card.name);
    name.className = 'card-shortcut-name';
    name.setAttribute('data-i18n-skip', 'true');
    name.textContent = card.name;
    button.append(circle, name);
    more.type = 'button';
    more.className = 'card-more';
    more.textContent = '⋮';
    more.title = 'פעולות';
    more.setAttribute('aria-label', `פעולות עבור ${card.name}`);
    more.setAttribute('aria-haspopup', 'menu');
    more.setAttribute('aria-expanded', 'false');
    let openTimer = null;
    button.addEventListener('click', (event) => {
      if (event.detail > 1) return;
      clearTimeout(openTimer);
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
  }

  function renderCards() {
    cardShortcuts.replaceChildren();
    const fragment = document.createDocumentFragment();
    const visibleCards = cards.filter((card) => card.hiddenFromHome !== true);
    visibleCards.forEach((card) => fragment.append(createCardShortcut(card)));
    cardShortcuts.append(fragment, addCardWrap);
    addCardButton.disabled = cardsFutureStorageBlocked;
    addCardButton.title = cardsFutureStorageBlocked
      ? 'הוספת כרטיסים חסומה עד לעדכון התוסף, כדי לא לפגוע בנתונים מגרסה חדשה יותר.'
      : 'הוסף כרטיס';
    if (!cardsStatus.textContent || cardsStatus.textContent === 'עדיין אין כרטיסים.' ||
        cardsStatus.textContent === 'כל הכרטיסים מוסתרים מדף הבית וזמינים בחיפוש.') {
      cardsStatus.textContent = visibleCards.length ? '' : (cards.length ? 'כל הכרטיסים מוסתרים מדף הבית וזמינים בחיפוש.' : 'עדיין אין כרטיסים.');
    }
    renderContentScopeCardOptions();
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
      const circle = document.createElement('span');
      const name = document.createElement('span');

      item.className = 'hidden-card-choice';
      checkbox.type = 'checkbox';
      checkbox.className = 'hidden-card-choice-checkbox';
      checkbox.dataset.cardId = String(card.id);
      checkbox.setAttribute('aria-label', `בחר את הכרטיס ${card.name}`);

      circle.className = 'hidden-card-choice-circle';
      circle.textContent = cardInitial(card.name);

      name.className = 'hidden-card-choice-name';
      name.setAttribute('data-i18n-skip', 'true');
      name.textContent = card.name;

      checkbox.addEventListener('change', updateHiddenCardsShowButton);
      item.append(checkbox, circle, name);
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
      for (const { index, card } of changed) cards[index] = card;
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
    if (title) button.title = title;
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
      cards[index] = previous;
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
    // The current Host API returns `openTabs` as a flat list of actual reader
    // panes. This is important when the reader is split: `tabs` can contain
    // composite tab objects, while `openTabs` contains both books.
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
    for (const raw of books) {
      const book = sanitizeCardBook(raw);
      if (!book) continue;
      const existing = editingCardBooks.find((item) => sameCardBook(item, book));
      if (!existing) {
        editingCardBooks.push(book);
        continue;
      }
      for (const position of book.positions) {
        if (!existing.positions.some((item) => item.index === position.index)) {
          existing.positions.push({ index: position.index });
        }
      }
    }
    renderEditorBooks();
  }

  function positionUnit(type) {
    if (type === 'text') return 'שורה';
    if (type === 'pdf') return 'עמוד';
    return 'מיקום';
  }


  const CARD_EDITOR_DRAFTS_KEY = 'home_page_card_editor_drafts_v1';
  const CARD_EDITOR_DRAFT_LIMIT = 20;
  const editorTocCache = new Map();
  let editorOpenBooks = [];
  let cardSuggestionMatches = [];
  let cardSuggestionTimer = null;
  let cardPreviewRequestId = 0;
  let currentCardDraftId = null;
  let suspendedCardDrafts = [];

  function setCardStatus(message = '', isError = false) {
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

  async function editorLibraryCall(method, book, extra = {}) {
    const rich = { ...editorBookIdentity(book), ...extra };
    try {
      return unwrapHostResponse(await window.Otzaria.call(method, rich));
    } catch (richError) {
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

  async function loadEditorPreview(book) {
    try {
      const content = await editorLibraryCall('library.getBookContent', book, {
        offset: 0,
        limit: 1800
      });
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

  async function loadEditorToc(book) {
    const key = JSON.stringify(editorBookIdentity(book));
    if (editorTocCache.has(key)) return editorTocCache.get(key);

    const normalizeEntries = (value) => Array.isArray(value)
      ? value.filter((item) => Number.isInteger(Number(item?.index)))
      : [];

    const regularPromise = editorLibraryCall('library.getBookToc', book)
      .then(normalizeEntries)
      .catch(() => []);

    const alternativePromise = (async () => {
      try {
        const bookId = String(book?.bookId || book?.title || '').trim();
        if (!bookId) return [];
        const structures = unwrapHostResponse(
          await window.Otzaria.call('library.listBookAltStructures', { bookId })
        );
        if (!Array.isArray(structures)) return [];

        const result = [];
        for (const structure of structures) {
          if (!structure?.key) continue;
          try {
            const data = unwrapHostResponse(
              await window.Otzaria.call('library.getBookAltToc', {
                bookId,
                structureKey: String(structure.key)
              })
            );
            const entries = normalizeEntries(data);
            if (!entries.length) continue;
            const rawTitle = String(structure.heTitle || structure.title || 'חלוקה נוספת');
            result.push({
              title: rawTitle === 'פרשה' ? 'פרשות' : rawTitle,
              entries
            });
          } catch {}
        }
        return result;
      } catch {
        return [];
      }
    })();

    const [regular, alternatives] = await Promise.all([
      regularPromise,
      alternativePromise
    ]);

    const toc = [];
    const hasSeveral = regular.length > 0 && alternatives.length > 0;
    if (regular.length) {
      if (hasSeveral) {
        toc.push({
          text: 'פרקים',
          index: regular[0].index,
          level: 1,
          isSection: true
        });
        toc.push(...regular.map((item) => ({
          ...item,
          level: Number(item.level || 1) + 1
        })));
      } else {
        toc.push(...regular);
      }
    }

    for (const section of alternatives) {
      toc.push({
        text: section.title,
        index: section.entries[0]?.index ?? editorFirstPosition(book),
        level: 1,
        isSection: true
      });
      toc.push(...section.entries.map((item) => ({
        ...item,
        level: Number(item.level || 1) + 1
      })));
    }

    editorTocCache.set(key, toc);
    return toc;
  }

  function fillEditorToc(select, toc, currentIndex, book) {
    select.replaceChildren();

    const first = document.createElement('option');
    first.value = String(editorFirstPosition(book));
    first.textContent = 'תחילת הספר';
    select.append(first);

    for (const item of toc) {
      const option = document.createElement('option');
      option.value = String(Number(item.index));
      const text = item.text || `מיקום ${item.index}`;
      if (item.isSection) {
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
      if (resumeEditor) cardEditor.close();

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
    cardPreviewTocSelect.classList.add('hidden');

    void loadEditorPreview(book).then((preview) => {
      if (requestId !== cardPreviewRequestId || !cardPreviewDialog.open) return;
      cardPreviewContent.textContent = preview;
    });

    void loadEditorToc(book).then((toc) => {
      if (requestId !== cardPreviewRequestId || !cardPreviewDialog.open) return;
      fillEditorToc(cardPreviewTocSelect, toc, location.index, book);
      cardPreviewTocLabel.classList.toggle('hidden', !toc.length);
      cardPreviewTocSelect.classList.toggle('hidden', !toc.length);
    });

    const decision = await askEditorBookConfirmation(book, hasNext);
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
      existing.positions.push({ index: selectedIndex });
      existing.index = existing.positions[0]?.index ?? selectedIndex;
      setCardStatus(`נוסף מיקום נוסף עבור “${book.title}”.`);
    } else {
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
    await searchBooksForCard(query);
    if (!cardSuggestionMatches.length) return;

    for (let index = 0; index < cardSuggestionMatches.length; index += 1) {
      const decision = await confirmAndAddEditorBook(
        cardSuggestionMatches[index],
        index < cardSuggestionMatches.length - 1
      );
      if (decision === 'add' || decision === 'cancel' || decision === 'duplicate') break;
    }
  }

  function normalizeEditingCardLayoutRules() {
    editingCardLayoutRules = sanitizeCardLayoutRules(editingCardLayoutRules, editingCardBooks.length);
  }

  function renderCardLayoutRules() {
    if (!cardLayoutRules) return;
    normalizeEditingCardLayoutRules();
    cardLayoutRules.replaceChildren();
    cardLayoutRulesEmpty?.classList.toggle('hidden', editingCardLayoutRules.length > 0);
    editingCardLayoutRules.forEach((rule, ruleIndex) => {
      const section = document.createElement('section');
      section.className = 'card-layout-rule';
      const header = document.createElement('div');
      header.className = 'card-layout-rule-header';
      const title = document.createElement('strong');
      title.textContent = `קבוצה ${ruleIndex + 1}`;
      const mode = document.createElement('select');
      mode.className = 'card-layout-rule-mode';
      mode.innerHTML = '<option value="side">הספרים האלה ייפתחו זה לצד זה</option><option value="large">הספרים האלה ייפתחו בחלונית גדולה</option>';
      mode.value = rule.mode;
      mode.setAttribute('aria-label', `אופן פתיחה לקבוצה ${ruleIndex + 1}`);
      mode.addEventListener('change', () => {
        if (mode.value === 'side' && rule.bookIndexes.length !== 2) {
          setCardStatus('בפתיחה זה לצד זה יש לבחור בדיוק שני ספרים.');
          mode.value = rule.mode;
          return;
        }
        rule.mode = mode.value;
        renderCardLayoutRules();
        persistCardEditorRecovery();
      });
      header.append(title, mode);
      const hint = document.createElement('div');
      hint.className = 'card-layout-rule-hint';
      hint.textContent = rule.mode === 'side'
        ? 'בחר בדיוק שני ספרים שייפתחו יחד.'
        : 'בחר ספר אחד או יותר; הם ייפתחו בחלוניות גדולות לפי הסדר בכרטיס.';
      const choices = document.createElement('div');
      choices.className = 'card-layout-rule-choices';
      editingCardBooks.forEach((book, bookIndex) => {
        const label = document.createElement('label');
        label.className = 'card-layout-book-choice';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = rule.bookIndexes.includes(bookIndex);
        checkbox.addEventListener('change', () => {
          let next = [...rule.bookIndexes];
          if (checkbox.checked) {
            if (rule.mode === 'side' && next.length >= 2) {
              checkbox.checked = false;
              setCardStatus('בפתיחה זה לצד זה אפשר לבחור בדיוק שני ספרים.');
              return;
            }
            if (!next.includes(bookIndex)) next.push(bookIndex);
          } else next = next.filter((index) => index !== bookIndex);
          if (rule.mode === 'side' && next.length !== 2) {
            setCardStatus('בפתיחה זה לצד זה יש לבחור בדיוק שני ספרים.');
          } else setCardStatus('');
          rule.bookIndexes = next.sort((x,y) => x-y);
          renderCardLayoutRules();
          persistCardEditorRecovery();
        });
        const text = document.createElement('span');
        text.textContent = `${bookIndex + 1}. ${book.title}`;
        label.append(checkbox, text);
        choices.append(label);
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'secondary card-layout-rule-remove';
      remove.textContent = 'הסר קבוצה';
      remove.addEventListener('click', () => {
        editingCardLayoutRules.splice(ruleIndex, 1);
        renderCardLayoutRules();
        persistCardEditorRecovery();
      });
      section.append(header, hint, choices, remove);
      cardLayoutRules.append(section);
    });
  }

  function addCardLayoutRule() {
    if (editingCardBooks.length < 2) {
      setCardStatus('כדי ליצור קבוצת פתיחה צריך לפחות שני ספרים בכרטיס.');
      return;
    }
    editingCardLayoutRules.push({ mode: 'side', bookIndexes: [0, 1] });
    renderCardLayoutRules();
    persistCardEditorRecovery();
  }

  function renderEditorBooks() {
    cardBooks.replaceChildren();
    cardBooksCount.textContent = String(editingCardBooks.length);
    normalizeEditingCardLayoutRules();
    renderCardLayoutRules();

    editingCardBooks.forEach((book, bookIndex) => {
      const card = cardBookTemplate.content.firstElementChild.cloneNode(true);
      card.dataset.bookIndex = String(bookIndex);
      card.classList.toggle('has-multiple-positions', book.positions.length > 1);

      const moveUp = card.querySelector('.move-book-up');
      const moveDown = card.querySelector('.move-book-down');
      moveUp.disabled = bookIndex === 0;
      moveDown.disabled = bookIndex === editingCardBooks.length - 1;
      moveUp.setAttribute('aria-label', `העבר את “${book.title}” למעלה`);
      moveDown.setAttribute('aria-label', `העבר את “${book.title}” למטה`);
      moveUp.addEventListener('click', () => {
        if (bookIndex === 0) return;
        [editingCardBooks[bookIndex - 1], editingCardBooks[bookIndex]] =
          [editingCardBooks[bookIndex], editingCardBooks[bookIndex - 1]];
        renderEditorBooks();
      });
      moveDown.addEventListener('click', () => {
        if (bookIndex >= editingCardBooks.length - 1) return;
        [editingCardBooks[bookIndex + 1], editingCardBooks[bookIndex]] =
          [editingCardBooks[bookIndex], editingCardBooks[bookIndex + 1]];
        renderEditorBooks();
      });

      card.querySelector('.book-title').textContent = book.title;
      card.querySelector('.book-details').textContent =
        `${bookTypeLabel(book.type)} · ` +
        (numericBookId(book.id) === null ? 'פתיחה לפי שם' : `ID ${book.id}`) +
        (book.path ? ` · ${book.path}` : '') +
        (book.positions.length > 1 ? ` · ${book.positions.length} מיקומים` : '');

      const urlElement = card.querySelector('.book-url');
      const updateUrl = () => {
        const linkLine = document.createElement('span');
        const positionsLine = document.createElement('span');
        linkLine.className = 'book-direct-link';
        linkLine.textContent = editorBookUrl(book);
        linkLine.title = linkLine.textContent;
        positionsLine.className = 'book-position-summary';
        positionsLine.textContent =
          `מיקומים: ${book.positions.map((position) =>
            editorNormalizeIndex(book, position.index)).join(', ')}`;
        urlElement.replaceChildren(linkLine, positionsLine);
      };
      updateUrl();

      const mode = card.querySelector('.position-mode-select');
      mode.value = book.positionMode === 'last' ? 'last' : 'fixed';
      card.querySelector('.positions-label').textContent = positionUnit(book.type);

      const applyMode = () => {
        const fixed = mode.value === 'fixed';
        card.querySelectorAll('.fixed-position-control').forEach((item) =>
          item.classList.toggle('hidden', !fixed)
        );
        card.querySelector('.duplicate-book-position').classList.toggle('hidden', !fixed);
      };
      mode.addEventListener('change', () => {
        book.positionMode = mode.value === 'last' ? 'last' : 'fixed';
        applyMode();
        persistCardEditorRecovery();
      });
      applyMode();

      const positionInputs = card.querySelector('.position-inputs');
      book.positions.forEach((position, positionIndex) => {
        const row = document.createElement('div');
        const input = document.createElement('input');
        const tocButton = document.createElement('button');
        const remove = document.createElement('button');
        const tocSelect = document.createElement('select');

        row.className = 'position-entry';
        position.index = editorNormalizeIndex(book, position.index);

        input.className = 'index-input';
        input.type = 'number';
        input.min = String(editorFirstPosition(book));
        input.step = '1';
        input.value = String(position.index);
        input.setAttribute('aria-label', `${positionUnit(book.type)} עבור ${book.title}`);

        tocButton.type = 'button';
        tocButton.className = 'position-toc-button secondary hidden';
        tocButton.textContent = '☰';
        tocButton.title = 'בחר מיקום מתוכן העניינים';
        tocButton.setAttribute('aria-label', 'בחר מיקום מתוכן העניינים');

        remove.type = 'button';
        remove.className = 'remove-position icon-button';
        remove.textContent = '×';
        remove.title = 'מחק מבואה זו';
        remove.setAttribute('aria-label', 'מחק מבואה זו');
        remove.classList.toggle('hidden', book.positions.length === 1);

        tocSelect.className = 'position-toc-select hidden';
        tocSelect.setAttribute('aria-label', `תוכן עניינים עבור ${book.title}`);

        input.addEventListener('input', () => {
          position.index = editorNormalizeIndex(book, input.value);
          delete position.ref;
          book.index = book.positions[0]?.index ?? editorFirstPosition(book);
          updateUrl();
          persistCardEditorRecovery();
        });

        tocButton.addEventListener('click', async () => {
          tocButton.disabled = true;
          tocButton.textContent = '…';
          const toc = await loadEditorToc(book);
          tocButton.disabled = false;
          tocButton.textContent = '☰';
          if (!toc.length) {
            tocButton.classList.add('hidden');
            setCardStatus(`תוכן עניינים אינו זמין עבור “${book.title}”.`);
            return;
          }
          fillEditorToc(tocSelect, toc, position.index, book);
          tocSelect.classList.remove('hidden');
        });

        tocSelect.addEventListener('change', () => {
          position.index = editorNormalizeIndex(book, tocSelect.value);
          delete position.ref;
          book.index = book.positions[0]?.index ?? editorFirstPosition(book);
          input.value = String(position.index);
          updateUrl();
          persistCardEditorRecovery();
        });

        remove.addEventListener('click', () => {
          book.positions.splice(positionIndex, 1);
          book.index = book.positions[0]?.index ?? editorFirstPosition(book);
          renderEditorBooks();
          setCardStatus(`המיקום הוסר מ“${book.title}”.`);
        });

        row.append(input, tocButton, remove, tocSelect);
        positionInputs.append(row);
      });

      void loadEditorToc(book).then((toc) => {
        if (!toc.length || !card.isConnected) return;
        card.querySelectorAll('.position-toc-button')
          .forEach((button) => button.classList.remove('hidden'));
      }).catch(() => {});

      card.addEventListener('dragstart', (event) => {
        draggingEditorBookIndex = bookIndex;
        card.classList.add('dragging');
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', String(bookIndex));
        }
      });
      card.addEventListener('dragover', (event) => {
        event.preventDefault();
        card.classList.add('drag-over');
      });
      card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
      card.addEventListener('drop', (event) => {
        event.preventDefault();
        const from = draggingEditorBookIndex ??
          Number(event.dataTransfer?.getData('text/plain'));
        if (!Number.isInteger(from) || from < 0 ||
            from >= editingCardBooks.length || from === bookIndex) return;
        const [moved] = editingCardBooks.splice(from, 1);
        editingCardBooks.splice(bookIndex, 0, moved);
        draggingEditorBookIndex = null;
        renderEditorBooks();
      });
      card.addEventListener('dragend', () => {
        draggingEditorBookIndex = null;
        card.classList.remove('dragging', 'drag-over');
      });

      card.querySelector('.remove-book').addEventListener('click', () => {
        editingCardBooks.splice(bookIndex, 1);
        renderEditorBooks();
      });

      card.querySelector('.duplicate-book-position').addEventListener('click', () => {
        const last = book.positions.at(-1)?.index ?? editorFirstPosition(book);
        book.positions.push({ index: editorNormalizeIndex(book, last) });
        renderEditorBooks();
        setCardStatus(`נוסף מיקום נוסף עבור “${book.title}”. בחר את המיקום הרצוי.`);
      });

      cardBooks.append(card);
    });

    if (!editingCardBooks.length) {
      setCardStatus('עדיין לא נוספו ספרים לכרטיס.');
    } else if (cardEditorStatus.textContent === 'עדיין לא נוספו ספרים לכרטיס.') {
      setCardStatus('');
    }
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

  async function setHostUnsavedChanges(hasChanges) {
    const next = Boolean(hasChanges);
    if (unsavedChangesState === next) return;
    try {
      await window.Otzaria.call('ui.setUnsavedChanges', {
        hasChanges: next,
        ...(next ? { message: window.HomeI18n?.language === 'en'
          ? 'Unsaved card edits will be lost.'
          : 'שינויים שלא נשמרו בכרטיס יאבדו.' } : {})
      });
      unsavedChangesState = next;
    } catch (error) {
      // This is a safety net only. Draft recovery remains authoritative.
      console.warn('[home-page] Could not update unsaved-changes flag', error);
    }
  }

  function refreshCardEditorUnsavedState() {
    if (!cardEditor.open || cardEditorBaselineSignature === null) return;
    const current = cardEditorDraftSignature();
    void setHostUnsavedChanges(current !== cardEditorBaselineSignature);
  }

  function establishCardEditorBaseline({ dirty = false } = {}) {
    cardEditorBaselineSignature = dirty ? '__restored_unsaved_draft__' : cardEditorDraftSignature();
    void setHostUnsavedChanges(dirty);
  }

  function captureCardEditorDraft() {
    if (!cardEditor.open) return null;
    return {
      draftId: currentCardDraftId || `new:${makeCardId()}`,
      cardId: editingCardId,
      books: cloneData(editingCardBooks),
      name: cardName.value,
      conflictDefault: cardConflictDefault.value,
      layoutRules: cloneData(editingCardLayoutRules),
      links: cardLinks.value,
      bookName: cardBookSearch.value,
      title: cardEditorTitle.textContent
    };
  }

  function persistSuspendedCardDrafts() {
    try {
      sessionStorage.setItem(
        CARD_EDITOR_DRAFTS_KEY,
        JSON.stringify(suspendedCardDrafts.slice(-CARD_EDITOR_DRAFT_LIMIT))
      );
    } catch (error) {
      console.warn('[home-page] Could not save editor drafts', error);
    }
    updateCardDraftNotice();
  }

  function persistCardEditorRecovery() {
    try {
      const draft = captureCardEditorDraft();
      if (!draft) return;
      const list = [
        ...suspendedCardDrafts.filter((item) => item.draftId !== draft.draftId),
        draft
      ].slice(-CARD_EDITOR_DRAFT_LIMIT);
      sessionStorage.setItem(CARD_EDITOR_DRAFTS_KEY, JSON.stringify(list));
      refreshCardEditorUnsavedState();
    } catch (error) {
      console.warn('[home-page] Could not update editor recovery', error);
    }
  }

  function loadCardEditorDrafts() {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(CARD_EDITOR_DRAFTS_KEY) || '[]');
      suspendedCardDrafts = Array.isArray(parsed)
        ? parsed.slice(-CARD_EDITOR_DRAFT_LIMIT).filter((draft) =>
            draft && typeof draft === 'object' && Array.isArray(draft.books)
          )
        : [];
    } catch {
      suspendedCardDrafts = [];
    }
    updateCardDraftNotice();
  }

  function stashCurrentCardDraft() {
    const draft = captureCardEditorDraft();
    if (!draft) return;
    suspendedCardDrafts = suspendedCardDrafts.filter((item) =>
      item.draftId !== draft.draftId &&
      (!draft.cardId || item.cardId !== draft.cardId)
    );
    suspendedCardDrafts.push(draft);
    if (suspendedCardDrafts.length > CARD_EDITOR_DRAFT_LIMIT) suspendedCardDrafts.shift();
    persistSuspendedCardDrafts();
  }

  function restoreCardEditorDraft(draft) {
    if (!draft) return false;
    currentCardDraftId = draft.draftId || `new:${makeCardId()}`;
    editingCardId = draft.cardId || null;
    editingCardBooks = (draft.books || []).map(sanitizeCardBook).filter(Boolean);
    cardName.value = String(draft.name || '').slice(0, 80);
    cardConflictDefault.value = ['ask', 'skip', 'move', 'reopen'].includes(draft.conflictDefault)
      ? draft.conflictDefault
      : 'ask';
    editingConflictDefault = cardConflictDefault.value;
    editingCardLayoutRules = sanitizeCardLayoutRules(draft.layoutRules, editingCardBooks.length);
    renderCardLayoutRules();
    cardLinks.value = String(draft.links || '').slice(0, 2000);
    cardBookSearch.value = String(draft.bookName || '').slice(0, 160);
    cardEditorTitle.textContent = String(
      draft.title || (editingCardId ? 'עריכת כרטיס' : 'כרטיס חדש')
    );
    deleteCardButton.classList.toggle('hidden', !editingCardId);
    setCardNameError('');
    setCardStatus('');
    renderEditorBooks();
    if (!cardEditor.open) cardEditor.showModal();
    establishCardEditorBaseline({ dirty: true });
    setTimeout(() => cardName.focus(), 0);
    return true;
  }

  function openCardEditor(card = null, initialBooks = []) {
    editingCardId = card?.id || null;
    currentCardDraftId = editingCardId ? `card:${editingCardId}` : `new:${makeCardId()}`;
    editingCardBooks = (card?.books || initialBooks).map(sanitizeCardBook).filter(Boolean);
    cardEditorTitle.textContent = card ? 'עריכת כרטיס' : 'כרטיס חדש';
    cardName.value = card?.name || '';
    cardBookSearch.value = '';
    cardLinks.value = '';
    editingConflictDefault = card?.conflictDefault || 'ask';
    cardConflictDefault.value = editingConflictDefault;
    editingCardLayoutRules = sanitizeCardLayoutRules(card?.layoutRules, editingCardBooks.length);
    renderCardLayoutRules();
    advancedCardOptions.classList.add('hidden');
    advancedCardOptionsButton.setAttribute('aria-expanded', 'false');
    deleteCardButton.classList.toggle('hidden', !card);
    setCardNameError('');
    setCardStatus('');
    hideCardSuggestions();
    renderEditorBooks();

    editorOpenBooks = [];
    void getOpenBooks().then((books) => {
      editorOpenBooks = books;
    }).catch(() => {});

    if (!cardEditor.open) cardEditor.showModal();
    cardEditorBaselineSignature = cardEditorDraftSignature();
    unsavedChangesState = false;
    void setHostUnsavedChanges(false);
    persistCardEditorRecovery();
    setTimeout(() => cardName.focus(), 0);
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
    const normalized = sanitizeCardBook(book);
    if (!normalized) return false;

    const targetPosition = normalized.positions?.[0]?.index ?? normalized.index ?? 0;
    const duplicate = editingCardBooks.some((existing) => {
      if (!sameCardBook(existing, normalized)) return false;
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

    editingCardBooks.push(normalized);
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
          badge: ''
        });
      }
    }

    return choices;
  }

  function renderToolbarCardChoices() {
    const query = normalizeToolbarCardQuery(toolbarCardSearch.value);
    const matches = toolbarCardChoices().filter((choice) =>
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

      title.textContent = choice.name;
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
    toolbarBookDetails.textContent =
      `הספר „${book.title}” במיקום ${toolbarBookLocationText(book)} יתווסף לעורך בלבד. ` +
      'הכרטיס ישתנה רק לאחר לחיצה על שמור.';
    toolbarCardSearch.value = '';
    activeToolbarCardIndex = -1;
    renderToolbarCardChoices();
    if (!toolbarCardDialog.open) toolbarCardDialog.showModal();
    setTimeout(() => toolbarCardSearch.focus(), 0);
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
      stashCurrentCardDraft();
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
      restoreCardEditorDraft(draft);
      addToolbarBookToEditor(book);
      return;
    }

    const card = cards.find((item) => item.id === choice.cardId);
    if (!card) {
      showPluginSnack('הכרטיס שנבחר אינו זמין עוד.');
      return;
    }

    openCardEditor(card);
    addToolbarBookToEditor(book);
  }

  function createCardFromToolbar(book) {
    if (cardEditor.open) {
      stashCurrentCardDraft();
      cardEditor.close();
    }
    openCardEditor(null, [book]);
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
    if (toolbarActionInProgress) return;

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
    if (cardEditor.open) cardEditor.close();
    cardEditorBaselineSignature = null;
    void setHostUnsavedChanges(false);
    editingCardId = null;
    currentCardDraftId = null;
    editingCardBooks = [];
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
      `הכרטיס “${card.name}” נשאר ללא ספרים או מבואות. ` +
      'אפשר למחוק אותו, או להמשיך בעריכה ולהוסיף לו תוכן.';

    return new Promise((resolve) => {
      const finish = (result) => {
        cardEmptyContinue.removeEventListener('click', continueEditing);
        cardEmptyDelete.removeEventListener('click', deleteEmpty);
        cardEmptyDialog.removeEventListener('cancel', cancel);
        if (cardEmptyDialog.open) cardEmptyDialog.close();
        if (result === 'continue' && resumeEditor && !cardEditor.open) cardEditor.showModal();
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
    const lines = cardLinks.value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (!lines.length) {
      setCardStatus('יש להדביק לפחות קישור אחד.', true);
      return;
    }

    const button = document.getElementById('parseLinksButton');
    setEditorButtonBusy(button, true, 'בודק קישורים…');
    cardEditorForm.setAttribute('aria-busy', 'true');
    setCardStatus(`בודק ${lines.length} קישורים…`);

    try {
      const parsedBooks = [];
      for (const line of lines) {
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

      let added = 0;
      for (const book of parsedBooks) {
        const existing = editingCardBooks.find((candidate) => sameCardBook(candidate, book));
        if (!existing) {
          editingCardBooks.push(book);
          added += 1;
          continue;
        }
        for (const position of book.positions) {
          if (!existing.positions.some((candidate) =>
            editorNormalizeIndex(existing, candidate.index) ===
            editorNormalizeIndex(book, position.index)
          )) {
            existing.positions.push({ ...position });
            added += 1;
          }
        }
      }

      cardLinks.value = '';
      renderEditorBooks();
      setCardStatus(`נוספו ${added} קישורים.`);
    } catch (error) {
      setCardStatus(error?.message || 'הוספת הקישורים נכשלה.', true);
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
      openCardEditor(null, books);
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

  function cardOpenRequestKey(book, index, navigateToPositionIfReused, openInSidePane) {
    return [
      cardBookIdentityKey(book) || `title:${String(book?.title || '')}`,
      index === null ? 'last' : String(Math.max(0, Math.trunc(Number(index) || 0))),
      navigateToPositionIfReused ? 'move' : 'keep',
      openInSidePane ? 'side' : 'tab'
    ].join('|');
  }

  async function callReaderOpenBook(book, index, navigateToPositionIfReused = false, openInSidePane = false) {
    const payload = cardBookOpenPayload(book, index, navigateToPositionIfReused);
    if (openInSidePane) payload.openInSidePane = true;
    const response = await window.Otzaria.call('reader.openBook', payload);
    return unwrapHostResponse(response) === true;
  }

  async function queueCardBookOpen(
    book,
    index,
    navigateToPositionIfReused = false,
    openInSidePane = false,
    requestCache = null
  ) {
    const key = cardOpenRequestKey(book, index, navigateToPositionIfReused, openInSidePane);
    if (requestCache?.has(key)) return requestCache.get(key);

    const operation = (async () => {
      let lastError = null;
      for (let attempt = 0; attempt <= CARD_OPEN_MAX_RETRIES; attempt += 1) {
        try {
          const opened = await callReaderOpenBook(book, index, navigateToPositionIfReused, openInSidePane);
          if (opened) return true;
          lastError = new Error('reader.openBook returned false');
          lastError.code = 'error.not_found';
        } catch (error) {
          lastError = error;
          const details = hostErrorDetails(error);
          if (!details.retryable && attempt >= 1) break;
        }
        if (attempt < CARD_OPEN_MAX_RETRIES) {
          await new Promise((resolve) => setTimeout(resolve, CARD_OPEN_RETRY_DELAY_MS * (attempt + 1)));
        }
      }
      const details = hostErrorDetails(lastError);
      logCardEvent('warn', 'reader.openBook.failed', {
        book: String(book?.title || book?.bookId || ''),
        identity: cardBookIdentityKey(book),
        index,
        openInSidePane,
        ...details
      });
      return false;
    })();

    if (requestCache) requestCache.set(key, operation);
    return operation;
  }

  async function verifyCardBooksOpen(books) {
    try {
      const openBooks = await getOpenBooks();
      return books.filter((book) => !openBooks.some((candidate) => sameCardBook(book, candidate)));
    } catch (error) {
      logCardEvent('warn', 'verifyOpenBooks.failed', hostErrorDetails(error));
      return [];
    }
  }

  async function focusPrimaryCardBook(primary, requestCache) {
    if (!primary?.entry?.book) return true;
    const index = primary.entry.index !== null
      ? primary.entry.index
      : Math.max(0, Math.trunc(Number(primary.current?.index) || 0));
    // Prefer the explicit host activation API when the exact reader tab is
    // already open. Fall back to openBook with reuse+navigate when the saved
    // position differs or the tab cannot be activated.
    if (await activateExistingBookTab(primary.entry.book, index)) return true;
    return queueCardBookOpen(primary.entry.book, index, true, false, null);
  }

  async function openCard(card, button) {
    if (!card?.books?.length) {
      cardsStatus.textContent = `בכרטיס „${card?.name || ''}” עדיין אין ספרים.`;
      return;
    }
    const openId = String(card.id || card.name || 'card');
    if (activeCardOpenIds.has(openId)) {
      cardsStatus.textContent = `הכרטיס „${card.name}” כבר בתהליך פתיחה.`;
      return;
    }
    activeCardOpenIds.add(openId);
    if (button) {
      button.disabled = true;
      button.setAttribute?.('aria-busy', 'true');
    }
    cardsStatus.textContent = `פותח את „${card.name}”…`;
    logCardEvent('info', 'start', { cardId: openId, bookCount: card.books.length });

    try {
      // Enrich identity before opening. This is a non-destructive migration:
      // unresolved books retain their previous identity and data.
      const canonicalBooks = await resolveCardBooksCanonical(card.books);
      const identityChanged = JSON.stringify(canonicalBooks) !== JSON.stringify(card.books);
      if (identityChanged) {
        const original = card.books;
        card.books = canonicalBooks;
        card.updatedAt = new Date().toISOString();
        if (!cardsDataQuarantined) {
          try {
            await saveCards();
            logCardEvent('info', 'identity.enriched', { cardId: openId });
          } catch (error) {
            card.books = original;
            logCardEvent('warn', 'identity.saveFailed', hostErrorDetails(error));
            // Use the enriched in-memory copy for this opening even when storage
            // is temporarily unavailable.
            card.books = canonicalBooks;
          }
        } else {
          logCardEvent('info', 'identity.enrichedInMemoryOnly', { cardId: openId });
        }
      }

      const entries = card.books.flatMap((book) => book.positionMode === 'fixed'
        ? book.positions.map((position) => ({
          book,
          index: Math.max(0, Math.trunc(Number(position.index) || 0))
        }))
        : [{ book, index: null }]);

      let openBooks = [];
      try { openBooks = await getOpenBooks(); } catch (error) {
        logCardEvent('warn', 'openState.unavailable', hostErrorDetails(error));
      }
      const matches = matchOpenBooksToEntries(entries, openBooks);
      const conflicts = entries.map((entry) => {
        const current = matches.get(entry);
        const currentIndex = Math.max(0, Math.trunc(Number(current?.index) || 0));
        return { entry, current, currentIndex, targetIndex: entry.index };
      }).filter((item) => item.current && item.targetIndex !== null && item.currentIndex !== item.targetIndex);

      let askedDecisions = null;
      if (conflicts.length && card.conflictDefault === 'ask') {
        askedDecisions = await askCardConflicts(conflicts);
        if (!askedDecisions) {
          cardsStatus.textContent = `פתיחת הכרטיס „${card.name}” בוטלה.`;
          return;
        }
      }

      const conflictsByEntry = new Map(conflicts.map((item) => [item.entry, item]));
      const plans = entries.map((entry) => {
        const current = matches.get(entry);
        const conflict = conflictsByEntry.get(entry);
        const action = !current
          ? 'open'
          : !conflict
            ? 'skip'
            : card.conflictDefault === 'ask'
              ? askedDecisions.get(entry) || 'skip'
              : card.conflictDefault;
        return { entry, current, action };
      });

      const primary = plans[0] || null;
      const openable = plans.filter((plan) => ['open', 'move', 'reopen'].includes(plan.action));
      const layoutRules = sanitizeCardLayoutRules(card.layoutRules, card.books.length);
      const sideBaseByBook = new Map();
      for (const rule of layoutRules) {
        if (rule.mode !== 'side' || rule.bookIndexes.length !== 2) continue;
        const base = card.books[rule.bookIndexes[0]];
        const side = card.books[rule.bookIndexes[1]];
        if (base && side && base !== side) sideBaseByBook.set(side, base);
      }

      // Keep enough state to continue safely if the visible WebView is suspended
      // while Otzaria switches to the reader. No book is removed from this job
      // until its open request is confirmed.
      pendingCardOpenResume = { cardId: openId, cardName: card.name, startedAt: Date.now() };
      const requestCache = new Map();
      const queued = [];
      const lastPromiseByBook = new Map();

      // Open ordinary books immediately. Side companions are chained after the
      // base has been confirmed so they attach to the intended reader tab.
      for (const plan of openable) {
        const baseBook = sideBaseByBook.get(plan.entry.book);
        let promise;
        if (baseBook) {
          const basePlan = plans.find((candidate) => candidate.entry.book === baseBook);
          let basePromise = lastPromiseByBook.get(baseBook);
          if (!basePromise && basePlan?.current) {
            const baseIndex = Math.max(0, Math.trunc(Number(basePlan.current.index) || 0));
            basePromise = queueCardBookOpen(baseBook, baseIndex, true, false, requestCache);
            lastPromiseByBook.set(baseBook, basePromise);
          }
          if (basePromise) {
            promise = Promise.resolve(basePromise).then((ok) => ok
              ? queueCardBookOpen(plan.entry.book, plan.entry.index, plan.action === 'move', true, requestCache)
              : queueCardBookOpen(plan.entry.book, plan.entry.index, plan.action === 'move', false, requestCache));
          } else {
            // Base is also new but not yet dispatched: open it first now.
            const baseEntry = basePlan?.entry || { book: baseBook, index: null };
            basePromise = queueCardBookOpen(baseBook, baseEntry.index, basePlan?.action === 'move', false, requestCache);
            lastPromiseByBook.set(baseBook, basePromise);
            queued.push({ plan: basePlan || { entry: baseEntry, action: 'open' }, focusOnly: true, dependency: true, promise: basePromise });
            promise = Promise.resolve(basePromise).then((ok) => ok
              ? queueCardBookOpen(plan.entry.book, plan.entry.index, plan.action === 'move', true, requestCache)
              : queueCardBookOpen(plan.entry.book, plan.entry.index, plan.action === 'move', false, requestCache));
          }
        } else {
          promise = queueCardBookOpen(plan.entry.book, plan.entry.index, plan.action === 'move', false, requestCache);
        }
        lastPromiseByBook.set(plan.entry.book, promise);
        queued.push({ plan, focusOnly: false, promise });
      }

      const results = await Promise.allSettled(queued.map((request) => request.promise));
      let opened = 0;
      results.forEach((result, index) => {
        if (queued[index].focusOnly) return;
        if (result.status === 'fulfilled' && result.value === true) opened += 1;
      });

      // Verify the actual host state and retry only books that are genuinely
      // missing. This catches false/failed RPCs without blindly opening every
      // book twice.
      const uniqueBooks = [];
      for (const book of card.books) {
        if (!uniqueBooks.some((existing) => sameCardBook(existing, book))) uniqueBooks.push(book);
      }
      let missing = await verifyCardBooksOpen(uniqueBooks);
      if (missing.length) {
        logCardEvent('warn', 'verify.missing', { cardId: openId, missing: missing.map((book) => book.title) });
        for (const book of missing) {
          const firstEntry = entries.find((entry) => sameCardBook(entry.book, book));
          const baseBook = sideBaseByBook.get(book);
          if (baseBook) {
            const baseEntry = entries.find((entry) => sameCardBook(entry.book, baseBook));
            await queueCardBookOpen(baseBook, baseEntry?.index ?? null, true, false, null);
            await queueCardBookOpen(book, firstEntry?.index ?? null, true, true, null);
          } else {
            await queueCardBookOpen(book, firstEntry?.index ?? null, true, false, null);
          }
        }
        missing = await verifyCardBooksOpen(uniqueBooks);
      }

      // Always focus the first card book after all layout work. According to
      // the SDK, navigateToPositionIfReused reuses the existing tab, so this is
      // a focus/navigation request rather than a duplicate opening.
      const focusOk = await focusPrimaryCardBook(primary, requestCache);
      pendingCardOpenResume = null;

      const retained = plans.filter((plan) => plan.action === 'skip').length;
      const handled = Math.min(entries.length, opened + retained);
      if (!missing.length && focusOk) {
        cardsStatus.textContent = `הכרטיס „${card.name}” נפתח.`;
        logCardEvent('info', 'complete', { cardId: openId, handled, entries: entries.length });
      } else {
        const failedNames = missing.map((book) => book.title).filter(Boolean).slice(0, 5);
        cardsStatus.textContent = missing.length
          ? `הכרטיס נפתח חלקית; לא נפתחו: ${failedNames.join(', ')}${missing.length > failedNames.length ? '…' : ''}.`
          : `הכרטיס נפתח, אך לא ניתן היה למקד את הספר הראשון.`;
        logCardEvent('error', 'incomplete', { cardId: openId, missing: failedNames, focusOk });
      }
    } catch (error) {
      const details = hostErrorDetails(error);
      cardsStatus.textContent = `פתיחת הכרטיס „${card.name}” נכשלה (${details.code}).`;
      logCardEvent('error', 'fatal', { cardId: openId, ...details });
    } finally {
      pendingCardOpenResume = null;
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
      const selected = Array.from(list.querySelectorAll('input:checked'))
        .map((checkbox) => card.books[Number(checkbox.dataset.index)])
        .filter(Boolean);
      dialog.close();
      if (!selected.length) return;
      await openCard({ ...card, books: selected }, { disabled: false });
    });
    dialog.showModal();
  }

  async function updateCardPositions(card) {
    const previous = cloneData(cards);
    try {
      const openBooks = await getOpenBooks();
      let updated = 0;
      card.books = card.books.map((book) => {
        const current = openBooks.find((candidate) => sameCardBook(book, candidate));
        if (!current) return book;
        updated += 1;
        return {
          ...book,
          index: current.index,
          positions: [{ index: current.index }],
          positionMode: 'fixed'
        };
      });
      card.updatedAt = new Date().toISOString();
      await saveCards();
      cardsStatus.textContent = updated
        ? `עודכנו ${updated} מיקומים בכרטיס „${card.name}”.`
        : 'לא נמצאו ספרים תואמים בין הספרים הפתוחים.';
    } catch (error) {
      cards = previous;
      renderCards();
      cardsStatus.textContent = 'עדכון המיקומים נכשל.';
      console.error('[home-page] Card position update failed', error);
    }
  }

  async function repairCardBooks(card) {
    const previous = cloneData(cards);
    try {
      const resolved = await resolveCardBooksCanonical(card.books);
      let changed = 0;
      resolved.forEach((book, index) => {
        if (JSON.stringify(book) !== JSON.stringify(card.books[index])) changed += 1;
      });
      if (!changed) {
        cardsStatus.textContent = 'כל מזהי הספרים כבר מעודכנים.';
        return;
      }
      card.books = resolved;
      card.updatedAt = new Date().toISOString();
      await saveCards();
      renderCards();
      cardsStatus.textContent = `עודכנו בבטחה ${changed} זהויות ספרים בכרטיס „${card.name}”.`;
      logCardEvent('info', 'repair.saved', { cardId: card.id, changed });
    } catch (error) {
      cards = previous;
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
    const title = window.HomeI18n?.language === 'en' ? 'Delete card' : 'מחיקת כרטיס';
    const content = window.HomeI18n?.language === 'en'
      ? `Delete card “${card.name}”?`
      : `למחוק את הכרטיס „${card.name}”?`;
    const subtitle = window.HomeI18n?.language === 'en'
      ? 'This action cannot be undone.'
      : 'לא ניתן לבטל פעולה זו לאחר המחיקה.';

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

  async function deleteCard(card, { confirmed = false } = {}) {
    if (!confirmed && !(await confirmCardDeletion(card))) return;
    const previous = [...cards];
    cards = cards.filter((item) => item.id !== card.id);
    renderCards();
    try {
      await saveCards();
      cardsStatus.textContent = `הכרטיס „${card.name}” נמחק.`;
      if (cardEditor.open) closeCardEditor();
    } catch (error) {
      cards = previous;
      renderCards();
      cardsStatus.textContent = 'מחיקת הכרטיס נכשלה.';
      console.error('[home-page] Card deletion failed', error);
    }
  }

  async function searchBooksForCard(query) {
    const sequence = ++cardSearchSequence;
    const normalized = String(query || '').trim();

    if (normalized.length < MIN_QUERY_LENGTH) {
      hideCardSuggestions();
      return [];
    }

    try {
      const data = await callHostWithRetry('library.findBooks', {
        query: normalized,
        limit: 10
      });
      const found = await Promise.all(
        normalizeBooks(data).map(enrichBookMetadata)
      );
      if (sequence !== cardSearchSequence) return [];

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
      if (sequence !== cardSearchSequence) return [];
      hideCardSuggestions();
      setCardStatus('חיפוש הספרים נכשל.', true);
      console.error('[home-page] Card book search failed', error);
      return [];
    }
  }

  function withPluginIconRefresh(url) {
    const value = String(url || '').trim();
    if (!value) return null;
    const separator = value.includes('?') ? '&' : '?';
    return `${value}${separator}bookHomeIconRefresh=${encodeURIComponent(PLUGIN_ICON_REFRESH_TOKEN)}`;
  }

  function absolutePluginImage(image) {
    const value = String(image || '').trim();
    if (!value) return null;
    if (value.startsWith('https://otzaria.org/')) return value;
    if (value.startsWith('/')) return `https://otzaria.org${value}`;
    return null;
  }

  function bundledPluginIcons() {
    const plugins = window.BUNDLED_PLUGIN_ICONS?.plugins;
    return plugins && typeof plugins === 'object' ? plugins : {};
  }

  function renderNativePluginIcon(container, iconAsset = DEFAULT_PLUGIN_ICON, source = null) {
    container.replaceChildren();
    const glyph = document.createElement('span');
    glyph.className = 'plugin-native-icon';
    glyph.setAttribute('aria-hidden', 'true');
    glyph.style.setProperty('--plugin-icon-url', `url("${iconAsset}")`);
    container.append(glyph);
    container.dataset.iconPriority = '1';
    container.dataset.iconSource = source || (iconAsset === DEFAULT_PLUGIN_ICON ? 'bundled-puzzle' : 'bundled-tool-icon');
  }

  function normalizeToolIconName(value) {
    return String(value || '')
      .trim()
      .replace(/^ic_fluent_/i, '')
      .replace(/\.(svg|png|webp)$/i, '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .toLowerCase();
  }

  function safeHostToolIconDataUrl(installedPlugin) {
    for (const candidate of [
      installedPlugin?.toolTabIconDataUrl,
      installedPlugin?.toolIconDataUrl,
      installedPlugin?.iconDataUrl
    ]) {
      const value = String(candidate || '').trim();
      if (/^data:image\/(?:svg\+xml|png|webp);/i.test(value)) return value;
    }
    return null;
  }

  function probeBundledToolIcon(container, iconName) {
    const normalized = normalizeToolIconName(iconName);
    if (!normalized || normalized === 'puzzle_piece_24_regular') return;
    const candidate = `assets/fluent-icons/${normalized}.svg`;
    const probe = new Image();
    probe.alt = '';
    probe.addEventListener('load', () => {
      if (!container.isConnected || Number(container.dataset.iconPriority || 0) > 1) return;
      renderNativePluginIcon(container, candidate, 'bundled-host-tool-icon');
    }, { once: true });
    probe.src = candidate;
  }

  function renderInstalledPluginToolIcon(container, installedPlugin, pluginName) {
    const iconName = String(installedPlugin?.toolTabIconName || '').trim() || 'puzzle_piece_24_regular';
    const dataUrl = safeHostToolIconDataUrl(installedPlugin);
    if (dataUrl) {
      renderNativePluginIcon(container, dataUrl, 'host-tool-icon-data');
      return;
    }

    const internalIcon = pluginIconAsset(iconName, pluginName);
    renderNativePluginIcon(
      container,
      internalIcon,
      internalIcon === DEFAULT_PLUGIN_ICON ? 'host-tool-icon-fallback' : 'bundled-host-tool-icon'
    );

    // If Otzaria reports a Fluent icon name that is already bundled but was not
    // present in the generated lookup table, discover it locally without any
    // network request. The current icon stays visible until the probe succeeds.
    if (internalIcon === DEFAULT_PLUGIN_ICON) probeBundledToolIcon(container, iconName);
  }

  function pluginIconAsset(iconName, pluginName) {
    const bundled = bundledPluginIcons();
    const normalizedPluginName = String(pluginName || '').trim();
    const requestedIconName = String(iconName || '').trim();

    // אחרי שניסינו את תמונת החנות, העדיפות היא לסמל שאוצריא עצמה
    // מציגה ב"כלים" (toolTabIconName). זהו מקור האמת לסמל הכלי.
    if (requestedIconName) {
      for (const entry of Object.values(bundled)) {
        if (entry?.iconName === requestedIconName && entry?.icon) {
          return entry.icon;
        }
      }
    }

    // תאימות לאחור: אם אין לנו עדיין את סמל הכלים בחבילה המקומית,
    // נסה מיפוי מקומי לפי שם התוסף.
    const byName = bundled[normalizedPluginName];
    if (byName?.icon) {
      return byName.icon;
    }

    const normalizedLookupName = normalizePluginCatalogName(normalizedPluginName);
    if (normalizedLookupName) {
      for (const [bundledName, entry] of Object.entries(bundled)) {
        if (normalizePluginCatalogName(bundledName) === normalizedLookupName && entry?.icon) {
          return entry.icon;
        }
      }
    }

    return DEFAULT_PLUGIN_ICON;
  }

  let pluginSnackTimer = null;

  function showPluginSnack(message) {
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
      await window.Otzaria.call('plugin.openOther', {
        pluginId
      });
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
        const circle = document.createElement('span');
        const name = document.createElement('span');

        item.className = 'hidden-card-choice';

        circle.className = 'hidden-card-choice-circle';
        circle.textContent = cardInitial(card.name);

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
          item.append(checkbox, circle, name);
        } else {
          item.classList.add('study-links-single-card');
          item.append(circle, name);
        }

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
      cards = previous;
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

  function compactPluginCatalog(catalog) {
    return (Array.isArray(catalog) ? catalog : []).map((plugin) => ({
      id: String(plugin?.id || '').trim() || null,
      pluginId: String(plugin?.pluginId || '').trim() || null,
      manifestId: String(plugin?.manifestId || '').trim() || null,
      packageId: String(plugin?.packageId || '').trim() || null,
      slug: String(plugin?.slug || '').trim() || null,
      name: String(plugin?.name || '').trim(),
      image: String(plugin?.image || '').trim() || null
    })).filter((plugin) => plugin.name);
  }

  function pluginCatalogVisualCandidates(catalogPlugin) {
    if (!catalogPlugin || typeof catalogPlugin !== 'object') return [];

    // Store image has absolute priority. If the store explicitly has no image
    // (image:null), do not waste time probing screenshots or a missing image
    // endpoint: immediately fall back to the icon Otzaria shows in Tools.
    const declaredImage = String(catalogPlugin?.image || '').trim();
    const url = absolutePluginImage(declaredImage);
    return url ? [withPluginIconRefresh(url)] : [];
  }

  function pumpPluginImageQueue() {
    while (pluginImageActiveLoads < PLUGIN_IMAGE_MAX_CONCURRENT && pluginImageQueue.length) {
      const task = pluginImageQueue.shift();
      pluginImageActiveLoads += 1;
      task().finally(() => {
        pluginImageActiveLoads = Math.max(0, pluginImageActiveLoads - 1);
        pumpPluginImageQueue();
      });
    }
  }

  function probePluginImage(url) {
    return new Promise((resolve, reject) => {
      const probe = new Image();
      probe.alt = '';
      probe.decoding = 'async';
      try { probe.fetchPriority = 'high'; } catch {}

      let settled = false;
      const finish = (callback, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        probe.onload = null;
        probe.onerror = null;
        callback(value);
      };

      const timer = setTimeout(() => {
        // A WebView image request can occasionally remain pending forever.
        // Rejecting here releases the shared queue so later plugin images are
        // still attempted instead of leaving the rest of the row blank.
        try { probe.src = ''; } catch {}
        finish(reject, new Error(`Plugin image timed out: ${url}`));
      }, PLUGIN_IMAGE_LOAD_TIMEOUT_MS);

      probe.onload = async () => {
        // WebView2 may report onload before it has decoded/painted the bitmap.
        // Waiting for decode here prevents the odd case where the real icon
        // becomes visible only after hover forces a repaint.
        try {
          if (typeof probe.decode === 'function') await probe.decode();
        } catch {
          // onload already proved that the image bytes are usable.
        }
        finish(resolve, url);
      };
      probe.onerror = () => finish(reject, new Error(`Plugin image failed: ${url}`));
      probe.src = url;
    });
  }

  function sharedPluginImageLoad(url, { retryFresh = true } = {}) {
    const stableUrl = String(url || '').trim();
    if (!stableUrl) return Promise.reject(new Error('Missing plugin image URL'));

    // One promise per stable image URL. This is especially important for
    // /logo.webp, which may be shared by many plugins without their own image.
    const existing = pluginImageLoads.get(stableUrl);
    if (existing) return existing;

    const promise = new Promise((resolve, reject) => {
      pluginImageQueue.push(async () => {
        try {
          resolve(await probePluginImage(stableUrl));
        } catch (firstError) {
          if (!retryFresh) {
            reject(firstError);
            return;
          }
          const refreshedUrl = withPluginIconRefresh(stableUrl);
          if (!refreshedUrl || refreshedUrl === stableUrl) {
            reject(firstError);
            return;
          }
          try {
            resolve(await probePluginImage(refreshedUrl));
          } catch (retryError) {
            reject(retryError);
          }
        }
      });
      pumpPluginImageQueue();
    });

    // Successful loads stay cached for the lifetime of this WebView. Failed
    // loads are removed so a later catalogue refresh/network recovery can retry.
    pluginImageLoads.set(stableUrl, promise);
    promise.catch(() => {
      if (pluginImageLoads.get(stableUrl) === promise) pluginImageLoads.delete(stableUrl);
    });
    return promise;
  }

  function loadRemotePluginImage(container, url, priority, source, { retryFresh = true } = {}) {
    if (!url) return;
    const requestToken = `${source}:${url}`;
    container.dataset.pendingIconRequest = requestToken;

    void sharedPluginImageLoad(url, { retryFresh }).then((resolvedUrl) => {
      if (!container.isConnected || container.dataset.pendingIconRequest !== requestToken) return;
      const currentPriority = Number(container.dataset.iconPriority || 0);
      if (currentPriority > priority) return;

      const image = document.createElement('img');
      image.alt = '';
      // The URL has already been loaded and decoded by probePluginImage().
      // Prefer synchronous decode for this tiny cached icon so WebView paints
      // it immediately instead of postponing the bitmap until pointer activity.
      image.decoding = 'sync';
      image.loading = 'eager';
      try { image.fetchPriority = 'high'; } catch {}
      image.className = 'plugin-loaded-image';
      image.src = resolvedUrl;
      container.replaceChildren(image);
      container.dataset.iconPriority = String(priority);
      container.dataset.iconSource = source;

      // Explicitly schedule a paint after replacing the native fallback.
      // This is intentionally not tied to hover/focus.
      requestAnimationFrame(() => {
        if (container.isConnected && container.dataset.pendingIconRequest === requestToken) {
          void container.getBoundingClientRect();
        }
      });
    }).catch(() => {
      // Keep the already-painted Tools/native fallback. A failed shared load is
      // deliberately not allowed to blank the shortcut.
    });
  }

  async function fetchPluginCatalog() {
    const stream = window.Otzaria.call('network.fetchStream', {
      url: withPluginIconRefresh(PLUGIN_CATALOG_URL)
    });
    if (!stream || typeof stream[Symbol.asyncIterator] !== 'function') {
      throw new Error('network.fetchStream did not return a stream');
    }
    let responseReceived = false;
    let ok = false;
    let body = '';
    for await (const chunk of stream) {
      if (chunk?.type === 'response') {
        responseReceived = true;
        ok = chunk.ok === true || (Number(chunk.status) >= 200 && Number(chunk.status) < 300);
      } else if (chunk?.type === 'data') {
        body += String(chunk.body || '');
        if (body.length > PLUGIN_CATALOG_MAX_BYTES) {
          throw new Error('Plugin catalog response is too large');
        }
      }
    }
    if (!responseReceived || !ok) throw new Error('Plugin catalog request failed');
    const parsed = JSON.parse(body);
    if (!Array.isArray(parsed)) throw new Error('Plugin catalog response is invalid');
    return parsed;
  }

  async function readCachedPluginCatalog() {
    try {
      const response = await window.Otzaria.call('storage.get', {
        key: PLUGIN_CATALOG_CACHE_KEY
      });
      return response?.success && Array.isArray(response.data) ? response.data : [];
    } catch {
      return [];
    }
  }

  async function writeCachedPluginCatalog(catalog) {
    try {
      await window.Otzaria.call('storage.set', {
        key: PLUGIN_CATALOG_CACHE_KEY,
        value: compactPluginCatalog(catalog)
      });
    } catch (error) {
      console.warn('[home-page] Plugin icon catalog cache failed', error);
    }
  }

  async function readPluginIconLastFullRefresh() {
    try {
      const response = await window.Otzaria.call('storage.get', {
        key: PLUGIN_ICON_LAST_FULL_REFRESH_KEY
      });
      const value = Number(response?.success ? response.data : 0);
      return Number.isFinite(value) && value > 0 ? value : 0;
    } catch {
      return 0;
    }
  }

  async function writePluginIconLastFullRefresh(timestamp = Date.now()) {
    try {
      await window.Otzaria.call('storage.set', {
        key: PLUGIN_ICON_LAST_FULL_REFRESH_KEY,
        value: Number(timestamp)
      });
    } catch (error) {
      console.warn('[home-page] Plugin icon refresh timestamp cache failed', error);
    }
  }

  function pluginHasCachedStoreImage(plugin, indexes) {
    const catalogPlugin = findCatalogPlugin(plugin, indexes);
    if (!catalogPlugin) return false;
    const declaredImage = String(catalogPlugin?.image || '').trim();
    return Boolean(declaredImage && absolutePluginImage(declaredImage));
  }


  function applyStoreVisual(container, catalogPlugin, { fresh = false } = {}) {
    // A plugin absent from the Store catalogue still receives the Store's
    // standard logo. All existing Store/custom-icon and Tools fallback logic
    // remains unchanged for the other cases.
    const declaredImage = String(catalogPlugin?.image || '').trim();
    const imageUrl = declaredImage
      ? absolutePluginImage(declaredImage)
      : PLUGIN_STORE_DEFAULT_IMAGE_URL;

    if (!imageUrl) return false;

    // Fast first paint uses the stable URL and therefore the WebView cache.
    // After the fresh Store catalogue arrives we intentionally request the same
    // image with this session's refresh token. This bypasses stale image bytes
    // while keeping the cached image visible until the current one has loaded.
    const requestedUrl = fresh ? withPluginIconRefresh(imageUrl) : imageUrl;
    loadRemotePluginImage(
      container,
      requestedUrl,
      declaredImage ? 4 : 3,
      declaredImage ? 'otzaria-store-image' : 'otzaria-store-default-logo',
      { retryFresh: !fresh }
    );
    return true;
  }

  function createPluginShortcut(installedPlugin, catalogPlugin) {
    const button = document.createElement('button');
    const icon = document.createElement('span');
    const name = document.createElement('span');

    const pluginName = String(installedPlugin?.name || '').trim();
    const hostIconName = String(installedPlugin?.toolTabIconName || '').trim()
      || 'puzzle_piece_24_regular';

    button.type = 'button';
    button.className = 'plugin-shortcut plugin-shortcut--launchable';
    button.setAttribute('aria-label', `פתח את ${pluginName}`);
    button.title = `פתח את ${pluginName}`;
    button.dataset.toolTabIconName = hostIconName;
    button.dataset.reportedToolTabIconName = String(installedPlugin?.toolTabIconName || '');
    button.dataset.pluginId = String(installedPlugin?.pluginId || '').trim();
    button.dataset.pluginName = pluginName;
    button.addEventListener('click', () => {
      void openInstalledPlugin(installedPlugin, button);
    });

    icon.className = 'plugin-shortcut-icon';

    // Baseline while the fresh store catalogue is loading: use whatever
    // plugin.listInstalled gives us for the Tools icon. If Otzaria returns its
    // documented puzzle fallback, keep that baseline rather than inventing an
    // inaccessible original icon.
    renderInstalledPluginToolIcon(icon, installedPlugin, pluginName);

    // Store ALWAYS wins over Tools when the plugin exists in the Store:
    // - custom image -> the plugin's Store image
    // - image:null -> exactly https://otzaria.org/logo.webp, matching the Store UI
    // The Tools icon remains only a temporary/loading or no-catalog fallback.
    applyStoreVisual(icon, catalogPlugin);

    name.className = 'plugin-shortcut-name';
    name.setAttribute('data-i18n-skip', 'true');
    name.textContent = pluginName;
    button.append(icon, name);
    return button;
  }

  function renderInstalledPluginShortcuts(installed, catalog = []) {
    const indexes = catalogPluginIndexes(catalog);
    const fragment = document.createDocumentFragment();
    installed.forEach((plugin) => {
      fragment.append(createPluginShortcut(plugin, findCatalogPlugin(plugin, indexes)));
    });
    pluginShortcuts.replaceChildren(fragment);
    pluginsStatus.textContent = installed.length ? '' : 'לא נמצאו תוספים מותקנים.';
  }



  async function syncInstalledPluginShortcutsIncrementally({ allowNetwork = true } = {}) {
    // Refresh only the installed-plugin list. Existing shortcut/icon DOM nodes are
    // preserved byte-for-byte, so focusing/resuming the home page cannot make
    // already-painted images blink.
    let installedResponse;
    try {
      installedResponse = await window.Otzaria.call('plugin.listInstalled', {});
    } catch (error) {
      console.warn('[home-page] Could not sync installed plugins incrementally', error);
      return;
    }

    const allInstalledPlugins = Array.isArray(unwrapHostResponse(installedResponse))
      ? unwrapHostResponse(installedResponse) : [];

    studyLinksPluginInfo = allInstalledPlugins.find(
      (plugin) => String(plugin?.pluginId || '') === 'study-links'
    ) || null;
    studyLinksInstalled = Boolean(studyLinksPluginInfo && studyLinksPluginInfo?.enabled !== false);
    importStudyLinksButton.classList.toggle('hidden', !studyLinksInstalled);
    importStudyLinksButton.disabled = !studyLinksInstalled;
    importStudyLinksButton.title = studyLinksInstalled && !studyLinksSupportsCardBridge()
      ? `גרסת שערי תורה נדרשת: ${MIN_STUDY_LINKS_BRIDGE_VERSION}`
      : '';

    const installed = allInstalledPlugins
      .filter((plugin) => {
        const name = String(plugin?.name || '').trim();
        return name &&
          name !== 'דף הבית' &&
          String(plugin?.pluginId || '').trim() !== 'book-home' &&
          plugin?.enabled !== false &&
          plugin?.showInTools !== false;
      })
      .map((plugin) => ({ ...plugin, canLaunch: Boolean(String(plugin?.pluginId || '').trim()) }));

    const existingButtons = [...pluginShortcuts.querySelectorAll('.plugin-shortcut')];
    const existingByKey = new Map();
    for (const button of existingButtons) {
      const id = String(button.dataset.pluginId || '').trim();
      const name = String(button.dataset.pluginName || '').trim();
      existingByKey.set(id ? `id:${id}` : `name:${name}`, button);
    }

    const liveKeys = new Set();
    const added = [];
    for (const plugin of installed) {
      const id = String(plugin?.pluginId || '').trim();
      const name = String(plugin?.name || '').trim();
      const key = id ? `id:${id}` : `name:${name}`;
      liveKeys.add(key);
      if (!existingByKey.has(key)) added.push(plugin);
    }

    // Remove only plugins that actually disappeared/turned hidden/disabled.
    for (const [key, button] of existingByKey) {
      if (!liveKeys.has(key)) button.remove();
    }

    if (!added.length) {
      pluginsStatus.textContent = installed.length ? '' : 'לא נמצאו תוספים מותקנים.';
      return;
    }

    const cachedCatalog = compactPluginCatalog(await readCachedPluginCatalog());
    const cachedIndexes = catalogPluginIndexes(cachedCatalog);

    // Append only newly-installed plugins. Existing icon nodes are never touched.
    const fragment = document.createDocumentFragment();
    for (const plugin of added) {
      fragment.append(createPluginShortcut(plugin, findCatalogPlugin(plugin, cachedIndexes)));
    }
    pluginShortcuts.append(fragment);
    pluginsStatus.textContent = '';

    if (!allowNetwork || pluginSuspended) return;

    // Only new plugins without a real cached Store image may trigger a catalogue
    // lookup. Existing plugin images remain completely untouched.
    const missingPluginKeys = new Set();
    for (const plugin of added) {
      if (pluginHasCachedStoreImage(plugin, cachedIndexes)) continue;
      const id = String(plugin?.pluginId || '').trim();
      const name = String(plugin?.name || '').trim();
      missingPluginKeys.add(id ? `id:${id}` : `name:${name}`);
    }
    if (!missingPluginKeys.size) return;

    try {
      const freshCatalog = compactPluginCatalog(await fetchPluginCatalog());
      updateInstalledPluginShortcutVisuals(added, freshCatalog, {
        fresh: true,
        onlyPluginKeys: missingPluginKeys
      });
      void writeCachedPluginCatalog(freshCatalog);
    } catch (error) {
      console.warn('[home-page] New plugin icon lookup failed; existing icons stay untouched', error);
    }
  }

  function updateInstalledPluginShortcutVisuals(installed, catalog = [], { fresh = false, onlyPluginKeys = null } = {}) {
    const indexes = catalogPluginIndexes(catalog);
    const buttons = [...pluginShortcuts.querySelectorAll('.plugin-shortcut')];
    const byId = new Map();
    const byName = new Map();
    for (const button of buttons) {
      const id = String(button.dataset.pluginId || '').trim();
      const name = String(button.dataset.pluginName || '').trim();
      if (id && !byId.has(id)) byId.set(id, button);
      if (name && !byName.has(name)) byName.set(name, button);
    }

    for (const plugin of installed) {
      const id = String(plugin?.pluginId || '').trim();
      const name = String(plugin?.name || '').trim();
      const pluginKey = id ? `id:${id}` : `name:${name}`;
      if (onlyPluginKeys && !onlyPluginKeys.has(pluginKey)) continue;
      const button = (id && byId.get(id)) || byName.get(name);
      const icon = button?.querySelector('.plugin-shortcut-icon');
      if (!icon) continue;
      applyStoreVisual(icon, findCatalogPlugin(plugin, indexes), { fresh });
    }
  }


  async function syncGrantedPermissions(payloadPermissions = null) {
    if (Array.isArray(payloadPermissions)) {
      grantedPermissions = new Set(payloadPermissions.map(String));
    }
    try {
      const response = await window.Otzaria.call('app.getGrantedPermissions', {});
      const data = unwrapHostResponse(response);
      if (Array.isArray(data?.permissions)) grantedPermissions = new Set(data.permissions.map(String));
    } catch (error) {
      console.warn('[home-page] Could not refresh granted permissions', error);
    }
    return grantedPermissions;
  }


  async function loadInstalledPluginShortcuts({ allowNetwork = true } = {}) {
    const sequence = ++pluginCatalogLoadSequence;
    pluginsStatus.textContent = 'טוען תוספים…';
    pluginShortcuts.replaceChildren();

    let installed = [];
    let cachedCatalog = [];
    let lastFullIconRefreshAt = 0;
    try {
      const [installedResponse, cached, cachedRefreshAt] = await Promise.all([
        window.Otzaria.call('plugin.listInstalled', {}),
        readCachedPluginCatalog(),
        readPluginIconLastFullRefresh()
      ]);
      lastFullIconRefreshAt = cachedRefreshAt;
      const installedData = unwrapHostResponse(installedResponse);
      const allInstalledPlugins = Array.isArray(installedData) ? installedData : [];
      studyLinksPluginInfo = allInstalledPlugins.find((plugin) => String(plugin?.pluginId || '') === 'study-links') || null;
      studyLinksInstalled = Boolean(studyLinksPluginInfo && studyLinksPluginInfo?.enabled !== false);
      importStudyLinksButton.classList.toggle('hidden', !studyLinksInstalled);
      importStudyLinksButton.disabled = !studyLinksInstalled;
      importStudyLinksButton.title = studyLinksInstalled && !studyLinksSupportsCardBridge()
        ? `גרסת שערי תורה נדרשת: ${MIN_STUDY_LINKS_BRIDGE_VERSION}`
        : '';
      installed = allInstalledPlugins
        .filter((plugin) => {
          const name = String(plugin?.name || '').trim();
          return name &&
            name !== 'דף הבית' &&
            String(plugin?.pluginId || '').trim() !== 'book-home' &&
            plugin?.enabled !== false &&
            plugin?.showInTools !== false;
        })
        .map((plugin) => ({ ...plugin, canLaunch: Boolean(String(plugin?.pluginId || '').trim()) }));
            cachedCatalog = compactPluginCatalog(cached);
      if (sequence !== pluginCatalogLoadSequence) return;
      // Keep the complete cached catalogue. Matching is done by stable ids when
      // available and otherwise by exact/normalised names. Pre-filtering by an
      // exact display name caused valid images to disappear after minor renames.
      renderInstalledPluginShortcuts(installed, cachedCatalog);
    } catch (error) {
      if (sequence !== pluginCatalogLoadSequence) return;
      studyLinksInstalled = false;
      studyLinksPluginInfo = null;
      importStudyLinksButton.classList.add('hidden');
      let fallbackCatalog = compactPluginCatalog(cachedCatalog);
      if (!fallbackCatalog.length && allowNetwork && !pluginSuspended) {
        try {
          fallbackCatalog = compactPluginCatalog(await fetchPluginCatalog());
          void writeCachedPluginCatalog(fallbackCatalog);
        } catch (catalogError) {
          console.warn('[home-page] Plugin display fallback failed', catalogError);
        }
      }
      installed = fallbackCatalog
        .filter((plugin) => plugin.name && plugin.name !== 'דף הבית')
        .map((plugin) => ({ name: plugin.name, pluginId: '', enabled: true, showInTools: true, canLaunch: false }));
      renderInstalledPluginShortcuts(installed, fallbackCatalog);
      pluginsStatus.textContent = installed.length
        ? 'התוספים מוצגים; פתיחה תתאפשר בגרסה התומכת ב־API המתאים.'
        : 'רשימת התוספים אינה זמינה בגרסת אוצריא הנוכחית.';
      console.warn('[home-page] Installed plugin list is unavailable; using display fallback', error);
      return;
    }

    if (!allowNetwork || !installed.length || pluginSuspended) return;

    // Cached icons are deliberately sticky across app/plugin launches: if a
    // plugin already has a Store image in the local catalogue, use that stable
    // cached image and do not refresh/download it merely because Otzaria started
    // again. A real image refresh happens only after 10 days (or for a missing icon).
    const cachedIndexes = catalogPluginIndexes(cachedCatalog);
    const missingPluginKeys = new Set();
    for (const plugin of installed) {
      if (pluginHasCachedStoreImage(plugin, cachedIndexes)) continue;
      const id = String(plugin?.pluginId || '').trim();
      const name = String(plugin?.name || '').trim();
      missingPluginKeys.add(id ? `id:${id}` : `name:${name}`);
    }

    const now = Date.now();
    // Migration from older builds: an existing catalogue already represents a
    // usable local icon cache. Start its 10-day clock now instead of immediately
    // re-downloading every image once just because the timestamp key is new.
    if (!lastFullIconRefreshAt && cachedCatalog.length) {
      lastFullIconRefreshAt = now;
      void writePluginIconLastFullRefresh(now);
    }
    const fullRefreshDue = !lastFullIconRefreshAt
      || now - lastFullIconRefreshAt >= PLUGIN_ICON_FULL_REFRESH_INTERVAL_MS;

    // Network is used only when something is missing, or once every 10 days for
    // a full icon refresh. Missing plugins keep retrying on later loads until the
    // Store actually provides an image for them.
    if (!fullRefreshDue && !missingPluginKeys.size) return;

    void (async () => {
      try {
        const catalogResponse = await fetchPluginCatalog();
        if (sequence !== pluginCatalogLoadSequence || pluginSuspended) return;
        const freshCatalog = compactPluginCatalog(catalogResponse);

        if (fullRefreshDue) {
          // Ten-day refresh: request current bytes for every Store image. The old
          // image remains painted until its replacement has loaded successfully.
          updateInstalledPluginShortcutVisuals(installed, freshCatalog, { fresh: true });
          void writePluginIconLastFullRefresh(Date.now());
        } else {
          // Normal startup: only plugins without a cached Store image are allowed
          // to download. Existing cached icons are left completely untouched.
          updateInstalledPluginShortcutVisuals(installed, freshCatalog, {
            fresh: true,
            onlyPluginKeys: missingPluginKeys
          });
        }

        // Keep catalogue metadata current. This does not force existing image
        // bytes to be downloaded; those remain sticky until the 10-day refresh.
        void writeCachedPluginCatalog(freshCatalog);
      } catch (error) {
        console.warn('[home-page] Plugin catalog refresh failed; cached icons remain in use', error);
      }
    })();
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
      button.title = `פתח את ${book.title} ב${closedHistoryLocation(book)}`;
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

  async function loadClosedHistory({ force = false, resetExpansion = false, stateResponse: existingStateResponse } = {}) {
    const now = Date.now();
    if (!force && now - lastClosedHistoryRefresh < 400) return;
    lastClosedHistoryRefresh = now;
    const sequence = ++closedHistorySequence;
    if (resetExpansion) closedHistoryVisibleLimit = 10;
    refreshClosedHistoryButton.disabled = true;
    closedHistoryStatus.textContent = 'טוען היסטוריה…';
    try {
      const [historyResponse, stateResponse] = await Promise.all([
        window.Otzaria.call('history.list', { limit: CLOSED_HISTORY_LIMIT }),
        existingStateResponse ?? window.Otzaria.call('reader.getCurrentState', {})
      ]);
      if (sequence !== closedHistorySequence) return;
      const history = unwrapHostResponse(historyResponse);
      const state = unwrapHostResponse(stateResponse);
      const openIdentities = new Set(
        readerTabs(state).flatMap((book) => historyIdentityAliases(book))
      );
      const seen = new Set();
      let closed = (Array.isArray(history) ? history : [])
        .map(normalizeHistoryBook)
        .filter(Boolean)
        .filter((book) => {
          const identity = historyIdentity(book);
          const isOpen = historyIdentityAliases(book).some((alias) => openIdentities.has(alias));
          if (isOpen || seen.has(identity)) return false;
          seen.add(identity);
          return true;
        });
      if (closed.length) {
        try {
          const resolvedResponse = await window.Otzaria.call('library.resolveBooks', {
            items: closed.map((book) => book.id !== null
              ? { id: book.id, type: book.type, ...(book.source ? { source: book.source } : {}) }
              : book.external
                ? { external: book.external }
                : { bookId: book.bookId, type: book.type, ...(book.source ? { source: book.source } : {}) })
          });
          const resolved = unwrapHostResponse(resolvedResponse);
          if (sequence !== closedHistorySequence) return;
          if (Array.isArray(resolved)) {
            closed = closed.map((book, index) => ({
              ...book,
              categoryPath: String(resolved[index]?.categoryPath || book.categoryPath || '').trim()
            }));
          }
        } catch (error) {
          console.warn('[home-page] Closed history paths could not be resolved', error);
        }
      }
      closedHistoryBooks = closed;
      renderClosedHistory(closedHistoryBooks);
      closedHistoryStatus.textContent = closedHistoryBooks.length ? '' : 'אין כרגע ספרים סגורים בהיסטוריה.';
    } catch (error) {
      if (sequence !== closedHistorySequence) return;
      closedHistoryList.replaceChildren(closedHistoryLoadMoreButton);
      closedHistoryRenderKey = '';
      closedHistoryLoadMoreButton.classList.add('hidden');
      closedHistoryStatus.textContent = 'לא ניתן לטעון את היסטוריית הספרים.';
      console.error('[home-page] Closed history loading failed', error);
    } finally {
      if (sequence === closedHistorySequence) refreshClosedHistoryButton.disabled = false;
    }
  }

  function currentOpenTabsSignature(state) {
    return readerTabs(state).map(historyIdentity).sort().join('|');
  }

  function stopClosedBooksMonitor() {
    closedBooksMonitorGeneration += 1;
    if (closedBooksMonitorTimer !== null) clearTimeout(closedBooksMonitorTimer);
    closedBooksMonitorTimer = null;
  }

  function scheduleClosedBooksMonitor(delay, generation) {
    if (generation !== closedBooksMonitorGeneration || pluginSuspended ||
        document.visibilityState === 'hidden' || closedBooksMonitorRunning ||
        closedBooksMonitorTimer !== null) return;
    closedBooksMonitorTimer = setTimeout(() => {
      closedBooksMonitorTimer = null;
      void monitorClosedBooks(generation);
    }, delay);
    closedBooksMonitorTimer?.unref?.();
  }

  async function monitorClosedBooks(generation) {
    if (generation !== closedBooksMonitorGeneration || closedBooksMonitorRunning ||
        pluginSuspended || document.visibilityState === 'hidden') return;
    closedBooksMonitorRunning = true;
    try {
      const response = await window.Otzaria.call('reader.getCurrentState', {});
      if (generation !== closedBooksMonitorGeneration || pluginSuspended ||
          document.visibilityState === 'hidden') return;
      const signature = currentOpenTabsSignature(unwrapHostResponse(response));
      if (openTabsSignature !== null && signature !== openTabsSignature) {
        void loadClosedHistory({ force: true, stateResponse: response });
      }
      openTabsSignature = signature;
    } catch (error) {
      console.warn('[home-page] Open tabs monitor failed', error);
    } finally {
      closedBooksMonitorRunning = false;
      scheduleClosedBooksMonitor(generation === closedBooksMonitorGeneration ? 1500 : 250,
        closedBooksMonitorGeneration);
    }
  }

  function startClosedBooksMonitor() {
    stopClosedBooksMonitor();
    scheduleClosedBooksMonitor(250, closedBooksMonitorGeneration);
  }

  async function cancelActiveContentSearch({ showMessage = false } = {}) {
    const iterator = activeContentIterator;
    contentSearchSequence += 1;
    activeContentIterator = null;
    contentSearchResults.setAttribute('aria-busy', 'false');
    if (showMessage) contentSearchStatus.textContent = 'החיפוש הושהה. אפשר להפעיל אותו שוב מהשדה.';
    if (typeof iterator?.return === 'function') {
      try { await iterator.return(); } catch {}
    }
  }

  function setStatus(message = '', isError = false) {
    status.textContent = message;
    status.classList.toggle('error', isError);
  }

  function clearResults() {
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
    if (!theme || !theme.colorScheme) return;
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
        (book.bookId || numericBookId(book.id) !== null || book.external) &&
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
    const id = numericBookId(book?.id);
    if (id !== null) {
      return `id:${id}|${String(book?.type || '')}|${String(book?.source || 'library')}`;
    }
    return [
      `book:${String(book?.bookId || '')}`,
      `type:${String(book?.type || '')}`,
      `source:${String(book?.source || '')}`,
      `folder:${finderBookFolderKey(book)}`
    ].join('|');
  }

  function flattenLibraryTree(node, parentPath = '') {
    if (!node || typeof node !== 'object') return [];

    const title = String(node.title || '').trim();
    const nodePath = String(node.path || '').trim();
    const currentPath = nodePath || (
      parentPath && title
        ? `${parentPath}\\${title}`
        : title || parentPath
    );

    const result = [];

    if (Array.isArray(node.books)) {
      for (const rawBook of node.books) {
        if (!rawBook || typeof rawBook.title !== 'string') continue;
        const book = {
          ...rawBook,
          categoryPath: currentPath || rawBook.categoryPath || '',
          path: currentPath || rawBook.path || ''
        };
        result.push(book);
      }
    }

    if (Array.isArray(node.categories)) {
      for (const category of node.categories) {
        result.push(...flattenLibraryTree(category, currentPath));
      }
    }

    return result;
  }

  async function getLibraryTreeBooks() {
    if (libraryTreeCache) return libraryTreeCache;
    if (libraryTreePromise) return libraryTreePromise;

    const sequence = ++libraryTreeSequence;
    libraryTreePromise = (async () => {
      const response = await window.Otzaria.call('library.getTree', {
        includeBooks: true
      });
      const tree = unwrapHostResponse(response);
      if (!tree || typeof tree !== 'object') return [];

      const books = flattenLibraryTree(tree);
      if (sequence === libraryTreeSequence) {
        libraryTreeCache = books;
      }
      return books;
    })().catch((error) => {
      console.warn('[book-home] Library tree lookup failed', error);
      return [];
    }).finally(() => {
      libraryTreePromise = null;
    });

    return libraryTreePromise;
  }

  async function enrichCategoryPathsBulk(books) {
    const input = Array.isArray(books) ? books : [];
    const indexed = input.map((book, index) => ({ index, id: numericBookId(book?.id) }))
      .filter((item) => item.id !== null);
    if (!indexed.length) return input;
    const output = input.map((book) => ({ ...book }));
    for (let start = 0; start < indexed.length; start += 20000) {
      const chunk = indexed.slice(start, start + 20000);
      try {
        const paths = await callHostWithRetry('library.resolveCategoryPaths', {
          ids: chunk.map((item) => item.id)
        }, { retries: 1 });
        if (!Array.isArray(paths)) continue;
        paths.forEach((path, offset) => {
          const target = chunk[offset];
          if (target && path && !output[target.index].categoryPath) {
            output[target.index].categoryPath = String(path);
          }
        });
      } catch (error) {
        const details = hostErrorDetails(error);
        if (details.code !== 'error.unknown_method') {
          console.debug('[book-home] Bulk category path lookup unavailable', error);
        }
        break;
      }
    }
    return output;
  }

  async function findPathBooks(query, regularBooks) {
    const treeBooks = await getLibraryTreeBooks();
    if (!treeBooks.length) return [];

    const regularKeys = new Set(regularBooks.map(treeBookKey));

    const candidates = treeBooks.filter((book) => {
      if (!libraryPathMatchesQuery(book.categoryPath || book.path, query)) return false;
      return !regularKeys.has(treeBookKey(book));
    });

    // Limit the secondary path results so a broad folder query does not
    // overwhelm the normal title results.
    const limited = candidates.slice(0, Math.max(20, SEARCH_LIMIT));

    return Promise.all(
      limited.map(async (book) => ({
        ...(await enrichBookMetadata(book)),
        _pathSearchMatch: true
      }))
    );
  }

  function numericBookId(value) {
    if (Number.isInteger(value) && value >= 0) return value;
    if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
      const parsed = Number(value);
      return Number.isSafeInteger(parsed) ? parsed : null;
    }
    return null;
  }

  async function enrichBookMetadata(book) {
    const id = numericBookId(book.id);
    const stableBookUid = String(book.bookUid || '').trim();
    const identity = stableBookUid
      ? { bookUid: stableBookUid }
      : id !== null
      ? {
          id,
          ...(book.type ? { type: book.type } : {}),
          ...(book.source ? { source: book.source } : {})
        }
      : book.external
        ? { external: book.external }
        : {
            bookId: book.bookId,
            ...(book.type ? { type: book.type } : {}),
            ...(book.source ? { source: book.source } : {})
          };

    try {
      const response = await window.Otzaria.call('library.getBookMetadata', identity);
      const metadata = unwrapHostResponse(response);
      if (!metadata || typeof metadata !== 'object') return book;
      return { ...book, ...metadata };
    } catch (error) {
      console.warn('[book-home] Metadata lookup failed', error);
      return book;
    }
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
    if (!book || openingBookId !== null) return;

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

  function createResultItem(book) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    const title = document.createElement('span');
    const details = document.createElement('span');
    const index = currentBooks.indexOf(book);

    button.type = 'button';
    button.className = 'result-button';
    button.id = `book-result-${index}`;
    button.setAttribute('role', 'option');
    button.setAttribute('aria-selected', String(index === activeResultIndex));
    button.classList.toggle('active', index === activeResultIndex);
    button.dataset.bookId = String(book.bookId ?? book.id);
    let selectionStarted = false;
    const selectBook = (event) => {
      event?.preventDefault?.();
      if (selectionStarted) return;
      selectionStarted = true;
      openBook(book, button);
    };
    button.addEventListener('mousedown', selectBook);
    button.addEventListener('click', selectBook);

    title.className = 'result-title';
    const resultTitle = String(book.title || 'ספר').trim();
    const exactLocation = book._resolvedReference
      ? String(book.reference || '').trim()
      : '';
    // Keep the existing result-title style and separator. The resolved
    // location belongs to the result's name itself, not to a separate label.
    title.textContent = exactLocation &&
      !normalizeSearchText(resultTitle).includes(normalizeSearchText(exactLocation))
      ? `${resultTitle} · ${exactLocation}`
      : resultTitle;
    details.className = 'result-details';
    details.textContent = bookResultDetails(book);
    details.title = details.textContent;

    button.append(title, details);
    item.append(button);
    return item;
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
      `book:${source || '*'}:${type || '*'}:${bookId}|folder:${finderBookFolderKey(book)}`;
    return `${identity}|index:${index == null ? '*' : index}`;
  }

  function dedupeFinderResults(books) {
    const seenLocations = new Set();
    const seenBooks = new Set();
    return (Array.isArray(books) ? books : []).filter((book) => {
      const locationKey = referenceLocationKey(book);
      const bookKey = treeBookKey(book);
      // Exact same book+resolved location must never appear twice. A normal
      // title result at the same default location is also suppressed when a
      // richer resolveRef result already represents it.
      if (seenLocations.has(locationKey)) return false;
      if (!book?.requestedReference && seenBooks.has(bookKey) &&
          (Number(book?.index) || 0) === 0) return false;
      seenLocations.add(locationKey);
      seenBooks.add(bookKey);
      return true;
    });
  }

  async function loadReferenceFinderSettings() {
    try {
      const stored = unwrapHostResponse(await window.Otzaria.call('storage.get', {
        key: 'book-home.reference-finder.include-personal-books'
      }));
      if (typeof stored === 'boolean') includePersonalReferenceBooks = stored;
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

  async function findReferenceBooks(query) {
    const normalized = String(query || '').trim();
    if (normalized.length < 2) return [];
    try {
      const data = await callHostWithRetry('library.resolveRef', {
        ref: normalized,
        // The native find-ref engine caps its ranked result set at 100.
        // Ask for the complete native window instead of silently truncating at 10.
        limit: 100
      }, { retries: 1 });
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
      const details = hostErrorDetails(error);
      if (details.code !== 'error.unknown_method' && details.code !== 'error.unavailable') throw error;
      // Defensive compatibility fallback for hosts that do not expose
      // resolveRef despite the declared minimum version.
      const parsed = parseReferenceQuery(normalized);
      if (!parsed) return [];
      const data = await callHostWithRetry('library.findBooks', {
        query: parsed.bookQuery,
        limit: 6
      }, { retries: 1 });
      const books = normalizeBooks(data);
      return Promise.all(books.map(async (book) => ({
        ...(await enrichBookMetadata(book)),
        requestedRef: parsed.ref,
        requestedReference: normalized
      })));
    }
  }

  function renderResults(books) {
    currentBooks = books;
    results.replaceChildren();
    const fragment = document.createDocumentFragment();
    books.forEach((book) => fragment.append(createResultItem(book)));
    results.append(fragment);
    results.classList.toggle('hidden', books.length === 0);
    input.setAttribute('aria-expanded', String(books.length > 0));
    if (activeResultIndex >= 0 && books[activeResultIndex]) {
      const activeId = `book-result-${activeResultIndex}`;
      input.setAttribute('aria-activedescendant', activeId);
      document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  async function searchBooks(rawQuery) {
    const query = rawQuery.trim();
    const currentSequence = ++searchSequence;

    if (query.length < MIN_QUERY_LENGTH) {
      clearResults();
      setStatus('');
      return;
    }

    setStatus('מחפש…');
    try {
      // Primary results: the normal title search remains first.
      const [response, referenceBooks] = await Promise.all([
        callHostWithRetry('library.findBooks', {
          query,
          limit: SEARCH_LIMIT
        }),
        findReferenceBooks(query).catch((error) => {
          console.warn('[book-home] Reference lookup failed; using title results', error);
          return [];
        })
      ]);

      if (currentSequence !== searchSequence) return;
      const regularBooks = await Promise.all(
        normalizeBooks(response).map(enrichBookMetadata)
      );

      // resolveRef uses the same find_ref engine as Otzaria's native
      // "איתור מקורות". Keep it additive to the existing title/path finder.
      // Resolved references are ranked first because they carry an exact
      // destination; dedupeFinderResults prevents duplicate book+location rows.
      const titleResults = dedupeFinderResults(
        await enrichCategoryPathsBulk([...referenceBooks, ...regularBooks])
      );

      if (currentSequence !== searchSequence) return;

      // Secondary results: books whose category/tree path contains the query,
      // including multi-folder paths such as:
      // שולחן ערוך\\יורה דעה\\קפג
      // for the query "שולחן ערוך יורה דעה".
      const pathResults = await findPathBooks(query, titleResults);

      if (currentSequence !== searchSequence) return;

      let combined = dedupeFinderResults([...titleResults, ...pathResults]);

      // If the user accidentally typed Hebrew using an English keyboard layout,
      // keep the original search intact and only try the converted form when it found nothing.
      const keyboardCorrectedQuery = !combined.length ? englishKeyboardToHebrew(query) : null;
      if (keyboardCorrectedQuery && keyboardCorrectedQuery !== query) {
        try {
          const correctedResponse = await window.Otzaria.call('library.findBooks', {
            query: keyboardCorrectedQuery,
            limit: SEARCH_LIMIT
          });
          if (currentSequence !== searchSequence) return;
          const correctedBooks = await Promise.all(
            normalizeBooks(unwrapHostResponse(correctedResponse)).map(enrichBookMetadata)
          );
          const correctedPathResults = await findPathBooks(keyboardCorrectedQuery, correctedBooks);
          combined = dedupeFinderResults([...correctedBooks, ...correctedPathResults]);
          if (combined.length) setStatus(`לא נמצאו תוצאות לפי ההקלדה המקורית; נמצאו תוצאות לפי „${keyboardCorrectedQuery}”.`);
        } catch (correctedError) {
          console.warn('[book-home] Keyboard-layout correction search failed', correctedError);
        }
      }

      activeResultIndex = -1;
      renderResults(combined);

      if (combined.length) {
        setStatus(
          pathResults.length
            ? `נמצאו ${titleResults.length} לפי שם ו-${pathResults.length} לפי נתיב.`
            : ''
        );
      } else {
        setStatus('לא נמצאו ספרים בשם או בנתיב זה');
      }
    } catch (error) {
      if (currentSequence !== searchSequence) return;
      clearResults();
      setStatus('לא ניתן לחפש כעת. נסה שוב.', true);
      console.error('[book-home] Search failed', error);
    }
  }

  function queueSearch() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => searchBooks(input.value), SEARCH_DELAY_MS);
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
    void runContentSearch();
  });

  contentNativeSearchButton.addEventListener('click', () => {
    void openNativeContentSearch();
  });

  referencePersonalBooksToggle.addEventListener('change', () => {
    includePersonalReferenceBooks = referencePersonalBooksToggle.checked;
    void saveReferenceFinderSettings();
    if (input.value.trim().length >= MIN_QUERY_LENGTH) void searchBooks(input.value);
  });

  contentSearchInput.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.altKey) return;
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
      void runContentSearch();
    }
  });

  contentSearchInput.addEventListener('input', () => {
    contentSearchClearButton.classList.toggle('hidden', !contentSearchInput.value);
    if (selectedContentMode === 'advanced') {
      renderExpertSearchEditors();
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

  contentSearchHistoryButton.addEventListener('click', () => {
    if (!contentSearchHistory.length) return;
    const willOpen = contentSearchHistoryPanel.classList.contains('hidden');
    contentSearchHistoryPanel.classList.toggle('hidden', !willOpen);
    contentSearchHistoryButton.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      contentSettingsPanel.classList.add('hidden');
      contentSettingsButton.setAttribute('aria-expanded', 'false');
    }
  });

  contentSettingsButton.addEventListener('click', (event) => {
    const willOpen = contentSettingsPanel.classList.contains('hidden');
    contentSettingsPanel.classList.toggle('hidden', !willOpen);
    contentSettingsButton.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) {
      closeContentSearchHistory();
      // Keyboard-generated clicks have detail === 0. Move focus into the
      // panel instead of leaving it stranded on the settings icon.
      if (event.detail === 0) {
        const modeButton = contentSettingsSelectedModeButton();
        if (modeButton) queueMicrotask(() => focusContentSettingsTarget(modeButton));
      }
    }
  });

  contentScopeButton.addEventListener('click', () => {
    const open = contentScopeMenu.classList.contains('hidden');
    contentScopeMenu.classList.toggle('hidden', !open);
    contentScopeButton.setAttribute('aria-expanded', String(open));
    if (open) contentScopeSearch.focus();
  });

  contentScopeSearch.addEventListener('input', () => {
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

  contentScopeCard.addEventListener('change', () => {
    contentScope.cardId = String(contentScopeCard.value || '');
    if (contentScope.cardId) contentScope.books = [];
    renderContentScope();
    void saveContentSearchSettings();
  });

  contentSearchLoadMore.addEventListener('click', () => {
    void loadMoreContentSearchResults();
  });

  contentScopeBase.addEventListener('change', () => {
    contentScope.baseBooksOnly = contentScopeBase.checked;
    renderContentScope();
    void saveContentSearchSettings();
  });

  Object.values(contentSettingElements).forEach((element) => {
    element.addEventListener('change', () => {
      updateContentSettingsAvailability();
      void saveContentSearchSettings();
    });
  });
  contentSettingElements.negativeQuery.addEventListener('input', () => {
    if (selectedContentMode === 'advanced') updateContentSettingsAvailability();
  });

  [contentAnyOrder, contentRegexEnabled, contentRegexCaseSensitive]
    .forEach((element) => element.addEventListener('change', () => {
      if (element === contentRegexEnabled) {
        contentRegexOptions.classList.toggle('hidden', !contentRegexEnabled.checked);
        contentAnyOrder.disabled = contentRegexEnabled.checked;
        if (contentRegexEnabled.checked) contentAnyOrder.checked = false;
      }
      void saveContentSearchSettings();
    }));

  contentModeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      if (selectedContentMode !== 'fuzzy') contentOptionsByMode[selectedContentMode] = readVisibleContentOptions();
      selectedContentMode = button.dataset.mode;
      updateContentSettingsAvailability(contentOptionsByMode[selectedContentMode] || {});
      void saveContentSearchSettings();
    });
  });

  contentResetSettings.addEventListener('click', () => {
    contentPerQueryState = { positive: null, negative: null };
    applyContentSettingsToForm(defaultContentSearchSettings);
    void saveContentSearchSettings();
  });

  importStudyLinksButton.addEventListener('click', () => { void requestStudyLinksImport(); });

  input.addEventListener('input', queueSearch);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && currentBooks.length) {
      event.preventDefault();
      activeResultIndex = Math.min(currentBooks.length - 1, activeResultIndex + 1);
      renderResults(currentBooks);
      return;
    }
    if (event.key === 'ArrowUp' && currentBooks.length) {
      event.preventDefault();
      activeResultIndex = Math.max(0, activeResultIndex - 1);
      renderResults(currentBooks);
      return;
    }
    if (event.key === 'Home' && currentBooks.length) {
      event.preventDefault();
      activeResultIndex = 0;
      renderResults(currentBooks);
      return;
    }
    if (event.key === 'End' && currentBooks.length) {
      event.preventDefault();
      activeResultIndex = currentBooks.length - 1;
      renderResults(currentBooks);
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
  input.addEventListener('blur', () => setTimeout(clearResults, 120));

  function focusFirstAddCardMenuItem() {
    const firstItem = addCardMenu.querySelector('[role="menuitem"]:not([disabled]):not(.hidden)');
    if (!(firstItem instanceof HTMLElement)) return;
    queueMicrotask(() => {
      try { firstItem.focus({ preventScroll: true }); } catch (_) { firstItem.focus(); }
    });
  }

  addCardButton.addEventListener('click', (event) => {
    const willOpen = addCardMenu.classList.contains('hidden');
    addCardMenu.classList.toggle('hidden', !willOpen);
    addCardButton.setAttribute('aria-expanded', String(willOpen));
    // Keyboard activation of the + button must enter the menu immediately.
    // Pointer activation keeps focus on the trigger, as users expect.
    if (willOpen && event.detail === 0) focusFirstAddCardMenuItem();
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
    if (action === 'empty') {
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
    clearTimeout(cardSuggestionTimer);
    cardSuggestionTimer = setTimeout(
      () => { void searchBooksForCard(cardBookSearch.value); },
      CARD_SEARCH_DELAY_MS
    );
    persistCardEditorRecovery();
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
    if (willOpen) {
      renderCardLayoutRules();
      addCardLayoutRuleButton?.focus();
    }
  })

  addCardLayoutRuleButton?.addEventListener('click', addCardLayoutRule);;

  cardConflictDefault.addEventListener('change', () => {
    editingConflictDefault = cardConflictDefault.value;
    persistCardEditorRecovery();
  });

  cardName.addEventListener('input', () => {
    if (cardName.value.trim()) setCardNameError('');
    persistCardEditorRecovery();
  });

  cardEditorForm.addEventListener('input', (event) => {
    if (event.target !== cardName && event.target !== cardBookSearch) {
      persistCardEditorRecovery();
    }
  });
  cardEditorForm.addEventListener('change', persistCardEditorRecovery);

  restoreCardDraftButton.addEventListener('click', () => {
    const previous = suspendedCardDrafts.at(-1);
    if (!previous) return;

    const current = captureCardEditorDraft();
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
    restoreCardEditorDraft(selected);
    setCardStatus('הטיוטה הקודמת נפתחה. הטיוטה שעבדת עליה נשמרה ברקע.');
  });

  window.addEventListener('beforeunload', persistCardEditorRecovery);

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
    closeCardEditor();
  });

  cardEditorForm.addEventListener('submit', async (event) => {
    event.preventDefault();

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
        editingCardId = null;
        currentCardDraftId = null;
        editingCardBooks = [];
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
      createdAt: existingIndex >= 0
        ? cards[existingIndex].createdAt
        : new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    if (existingIndex >= 0) cards[existingIndex] = nextCard;
    else cards.push(nextCard);
    renderCards();

    try {
      await saveCards();
      cardsStatus.textContent = '';
      suspendedCardDrafts = suspendedCardDrafts.filter((draft) =>
        draft.cardId !== editingCardId && draft.draftId !== currentCardDraftId
      );
      persistSuspendedCardDrafts();
      closeCardEditor();
    } catch (error) {
      cards = previous;
      renderCards();
      setCardStatus('שמירת הכרטיס נכשלה.', true);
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
    if (card) await deleteCard(card);
  });


  document.addEventListener('click', (event) => {
    if (!event.target.closest?.('.card-actions-menu') &&
        !event.target.closest?.('.card-more')) {
      closeCardActionsMenus();
    }
    if (!event.target.closest?.('.add-card-wrap')) {
      addCardMenu.classList.add('hidden');
      addCardButton.setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest?.('.add-card-wrap')) {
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
  refreshClosedHistoryButton.addEventListener('click', () => void loadClosedHistory({ force: true, resetExpansion: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      stopClosedBooksMonitor();
      return;
    }
    if (!pluginSuspended) {
      void loadClosedHistory();
      startClosedBooksMonitor();
      const active = document.activeElement;
      const hasMeaningfulFocus = active && active !== document.body && active !== document.documentElement;
      if (!hasMeaningfulFocus) focusBookSearchOnActivation();
    }
  });
  window.addEventListener('pageshow', () => {
    if (!pluginSuspended) void loadClosedHistory();
  });
  window.addEventListener('pagehide', () => {
    if (activationFocusTimer) { clearInterval(activationFocusTimer); activationFocusTimer = null; }
    stopClosedBooksMonitor();
    void cancelActiveContentSearch();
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

  window.Otzaria.on('plugin.boot', async (payload) => {
    focusBookSearchOnActivation({ force: true });
    libraryTreeCache = null;
    libraryTreePromise = null;
    pluginSuspended = false;
    grantedPermissions = new Set(Array.isArray(payload?.permissions) ? payload.permissions.map(String) : []);
    applyTheme(payload?.theme);
    applyHostLanguage(payload?.app?.language || 'he', payload?.app?.textDirection || 'rtl');
    await syncGrantedPermissions(payload?.permissions);
    // Make the host's native '+' / "כרטיסייה חדשה" button open or focus
    // the home-page plugin. Registration is global in Otzaria, so this works
    // even when the current WebView is later suspended/disposed.
    try {
      await window.Otzaria.call('plugin.setNewTabPage', { enabled: true });
    } catch (error) {
      console.warn('[home-page] Could not register as the native new-tab page', error);
    }
    initializeInstalledPluginShortcutsOnce({ allowNetwork: !grantedPermissions.size || grantedPermissions.has('network.access') });
    cardsLoadPromise = loadCards();
    void cardsLoadPromise;
    loadCardEditorDrafts();
    void loadClosedHistory({ force: true, resetExpansion: true });
    startClosedBooksMonitor();
    await loadContentSearchOptions();
    await Promise.all([
      loadContentSearchSettings(),
      loadContentSearchHistory(),
      loadReferenceFinderSettings()
    ]);
    focusBookSearchOnActivation();
  });

  window.Otzaria.on('plugin.page_opened', (data) => {
    if (data?.openedBy === 'study-links') void receiveStudyLinksTransfer(data);
    libraryTreeCache = null;
    libraryTreePromise = null;
    pluginSuspended = false;
    // Do not reload plugin shortcuts here. page_opened can target an already-live
    // WebView and rebuilding the icon nodes would make them flash on activation.
    initializeInstalledPluginShortcutsOnce({ allowNetwork: !grantedPermissions.size || grantedPermissions.has('network.access') });
    void loadClosedHistory({ force: true, resetExpansion: true });
    startClosedBooksMonitor();
    focusBookSearchOnActivation();
  });

  window.Otzaria.on('plugin.suspended', () => {
    if (pendingCardOpenResume) {
      logCardEvent('info', 'plugin.suspendedDuringOpen', pendingCardOpenResume);
    }
    if (activationFocusTimer) { clearInterval(activationFocusTimer); activationFocusTimer = null; }
    if (cardEditor.open) stashCurrentCardDraft();
    pluginSuspended = true;
    stopClosedBooksMonitor();
    clearTimeout(debounceTimer);
    clearTimeout(cardSearchTimer);
    clearTimeout(cardSuggestionTimer);
    clearTimeout(contentScopeSearchTimer);
    void cancelActiveContentSearch({ showMessage: true });
  });

  window.Otzaria.on('plugin.resumed', () => {
    pluginSuspended = false;
    if (pendingCardOpenResume) {
      // Do not cancel a card-open operation on resume. The open routine
      // verifies actual reader state and retries any book that is still missing.
      logCardEvent('info', 'plugin.resumedDuringOpen', pendingCardOpenResume);
    }
    void syncHostLanguage();
    // Resume checks only whether plugins were added/removed. Existing shortcut
    // and icon DOM nodes are preserved, so there is no visual refresh or blink.
    void syncGrantedPermissions().then(() =>
      syncInstalledPluginShortcutsIncrementally({
        allowNetwork: !grantedPermissions.size || grantedPermissions.has('network.access')
      })
    );
    setTimeout(() => { void syncHostLanguage(); }, 60);
    focusBookSearchOnActivation({ force: true });
    void loadClosedHistory({ force: true, resetExpansion: true });
    startClosedBooksMonitor();
  });

  window.Otzaria.on('plugin.permissions_changed', (payload) => {
    const permissions = Array.isArray(payload?.permissions) ? payload.permissions : [];
    grantedPermissions = new Set(permissions.map(String));
    void syncInstalledPluginShortcutsIncrementally({
      allowNetwork: grantedPermissions.has('network.access')
    });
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
    const isEnglish = /^en(?:-|$)|^english/i.test(String(language));
    window.HomeI18n?.setLanguage(language, direction || (isEnglish ? 'ltr' : 'rtl'));
    // These two search placeholders are host-facing static UI and must not
    // depend on MutationObserver timing. Force them after every language sync.
    applyStaticLanguageUi(isEnglish);
    if (lastHostTheme) applyTheme(lastHostTheme);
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
    if (payload?.key === 'key-settings-language' && payload?.newValue != null) {
      applyHostLanguage(String(payload.newValue));
      return;
    }
    void syncHostLanguage(payload);
  });

  window.Otzaria.on('theme.changed', applyTheme);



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
