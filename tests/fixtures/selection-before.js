// Unmodified selection functions from script.js at
// 36b4cd48fafa9cf48dc720062e5d62acf658cb52 (version 0.1.5).
// Kept only for deterministic before/after operation counts.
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

