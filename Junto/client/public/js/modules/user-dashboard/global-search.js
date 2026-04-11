// client/public/js/modules/user-dashboard/global-search.js - ENHANCED
import { debounce, t } from "../helpers.js";

class EnhancedSearch {
  constructor() {
    this.searchInput = document.getElementById("global-search-input");
    this.resultsContainer = document.getElementById("global-search-results");
    this.searchContainer = document.getElementById("global-search-container");
    this.clearBtn = document.getElementById("clear-search-btn");

    this.searchHistory = JSON.parse(
      localStorage.getItem("searchHistory") || "[]",
    );

    this.init();
  }

  init() {
    if (!this.searchInput) return;

    // البحث أثناء الكتابة
    const debouncedSearch = debounce((query) => {
      this.performSearch(query);
    }, 300);

    this.searchInput.addEventListener("input", (e) => {
      const query = e.target.value.trim();
      this.toggleClearButton(query);
      debouncedSearch(query);
    });

    // Focus/Blur events
    this.searchInput.addEventListener("focus", () => {
      this.showRecentSearches();
    });

    // Event delegation for results container (fast and low-overhead)
    if (this.resultsContainer) {
      this.resultsContainer.addEventListener("click", (e) =>
        this._onResultsClick(e),
      );
    }

    this.searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        this.hideResults();
        this.searchInput.blur();
      } else if (e.key === "Enter") {
        this.saveToHistory(this.searchInput.value.trim());
      }
    });

    // Clear button
    if (this.clearBtn) {
      this.clearBtn.addEventListener("click", () => {
        this.searchInput.value = "";
        this.hideResults();
        this.searchInput.focus();
      });
    }

    // Click outside
    document.addEventListener("click", (e) => {
      if (this.searchContainer && !this.searchContainer.contains(e.target)) {
        this.hideResults();
      }
    });
  }

  toggleClearButton(query) {
    if (this.clearBtn) {
      this.clearBtn.style.display = query.length > 0 ? "block" : "none";
    }
  }

  showRecentSearches() {
    if (this.searchInput.value.trim().length > 0) return;

    if (this.searchHistory.length === 0) {
      this.showPopularSearches();
      return;
    }

    this.resultsContainer.innerHTML = `
      <div class="header-dropdown-header">
        <h3 class="header-dropdown-title">${t(
          "user_dashboard.global_search.recent_searches",
          "Recent Searches",
        )}</h3>
        <button class="clear-history-btn" style="font-size: 12px; color: var(--text-light);">
          ${t("user_dashboard.global_search.clear_all", "Clear All")}
        </button>
      </div>
      <div class="header-dropdown-content">
        ${this.searchHistory
          .slice(0, 5)
          .map(
            (item, idx) => `
          <div class="header-search-result-item recent-search" data-index="${idx}">
            <i class="fas fa-history"></i>
            <div class="header-notification-details">
              <p class="header-notification-text">${item.query}</p>
              <p class="header-notification-time">${new Date(
                item.timestamp,
              ).toLocaleDateString()}</p>
            </div>
            <button class="delete-recent" data-index="${idx}" aria-label="${t(
              "user_dashboard.global_search.delete",
              "Delete",
            )}">&times;</button>
          </div>
        `,
          )
          .join("")}
      </div>
    `;

    this.showResults();

    // زر مسح السجل
    document
      .querySelector(".clear-history-btn")
      ?.addEventListener("click", (e) => {
        e.stopPropagation();
        this.clearHistory();
      });
  }

  showPopularSearches() {
    // يمكن جلب هذا من الخادم أو استخدام بيانات محلية
    const popularSearches = [
      "meeting",
      "workspace",
      "settings",
      "profile",
      "calendar",
    ];

    this.resultsContainer.innerHTML = `
      <div class="header-dropdown-header">
        <h3 class="header-dropdown-title">${t(
          "user_dashboard.global_search.popular_searches",
          "Popular Searches",
        )}</h3>
      </div>
      <div class="header-dropdown-content">
        ${popularSearches
          .map(
            (item, idx) => `
          <div class="header-search-result-item popular-search" data-index="${idx}">
            <i class="fas fa-fire"></i>
            <div class="header-notification-details">
              <p class="header-notification-text">${t(
                `user_dashboard.global_search.popular.${item}`,
                item,
              )}</p>
            </div>
          </div>
        `,
          )
          .join("")}
      </div>
    `;

    this.showResults();

    // interaction handled via delegated click handler on results container (faster)
  }

  async performSearch(query) {
    if (query.length < 1) {
      this.showRecentSearches();
      return;
    }

    // إظهار حالة التحميل
    const searchingText = t(
      "user_dashboard.global_search.searching_for",
      `Searching for "{query}"...`,
    ).replace("{query}", this.escapeHtml(query));

    this.resultsContainer.innerHTML = `
      <div class="header-search-loading">
        <div class="spinner"></div>
        <p>${searchingText}</p>
      </div>
    `;
    this.showResults();

    try {
      const response = await fetch(
        `/api/v1/search/global?q=${encodeURIComponent(query)}`,
        { credentials: "include" },
      );
      const results = await response.json();

      if (!response.ok) {
        throw new Error(results.message || "Search failed");
      }

      this.renderResults(results, query);
      this.saveToHistory(query);
    } catch (error) {
      console.error("Search error:", error);
      this.showError(
        t(
          "user_dashboard.global_search.search_failed",
          "Search failed. Please try again.",
        ),
      );
    }
  }

  // Escape HTML to avoid XSS when inserting highlighted HTML
  escapeHtml(s) {
    if (s == null) return "";
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  // Highlight matching portions based on query (supports subsequence highlighting)
  highlightMatch(query, text) {
    if (!query || !text) return this.escapeHtml(text);
    const q = query.toLowerCase().trim();
    const t = text || "";
    const tl = t.toLowerCase();

    // 1) Exact or contains substring -> wrap the consecutive substring first (longest match)
    const idx = tl.indexOf(q);
    if (idx !== -1) {
      return (
        this.escapeHtml(t.slice(0, idx)) +
        `<span class="search-highlight">${this.escapeHtml(
          t.slice(idx, idx + q.length),
        )}</span>` +
        this.escapeHtml(t.slice(idx + q.length))
      );
    }

    // 2) startsWith
    if (tl.startsWith(q)) {
      return (
        `<span class="search-highlight">${this.escapeHtml(
          t.slice(0, q.length),
        )}</span>` + this.escapeHtml(t.slice(q.length))
      );
    }

    // 3) subsequence highlighting: highlight each matched character in order
    let res = "";
    let qi = 0;
    for (let i = 0; i < t.length; i++) {
      if (qi < q.length && tl[i] === q[qi]) {
        res += `<span class="search-highlight">${this.escapeHtml(t[i])}</span>`;
        qi++;
      } else {
        res += this.escapeHtml(t[i]);
      }
    }

    return res;
  }

  renderResults(results, query) {
    // Build with DocumentFragment for better performance
    // reset scroll to top when rendering new results
    if (this.resultsContainer) {
      this.resultsContainer.scrollTop = 0;
      this.resultsContainer.innerHTML = "";
    }

    if (!results || results.length === 0) {
      // spelling suggestion
      const suggestion = this.getSpellingSuggestion(query);
      if (suggestion) {
        const noResultsFor = t(
          "user_dashboard.global_search.no_results_for",
          `No results for "{query}"`,
        ).replace("{query}", this.escapeHtml(query));
        const didYouMean = t(
          "user_dashboard.global_search.did_you_mean",
          "Did you mean:",
        );

        this.resultsContainer.innerHTML = `
          <div class="header-search-empty">
            <i class="fas fa-search"></i>
            <p>${noResultsFor}</p>
            <div class="search-suggestion">
              ${didYouMean} <a href="#" class="spelling-suggestion">${this.escapeHtml(
                suggestion,
              )}</a>?
            </div>
          </div>
        `;

        // delegated handler will catch this click too
      } else {
        const noResultsFound = t(
          "user_dashboard.global_search.no_results_found",
          `No results found for "{query}"`,
        ).replace("{query}", this.escapeHtml(query));
        const tryDifferent = t(
          "user_dashboard.global_search.try_different",
          "Try different keywords",
        );

        this.resultsContainer.innerHTML = `
          <div class="header-search-empty">
            <i class="fas fa-search"></i>
            <p>${noResultsFound}</p>
            <small>${tryDifferent}</small>
          </div>
        `;
      }

      this.showResults();
      return;
    }

    const frag = document.createDocumentFragment();

    results.forEach((categoryData) => {
      const categoryTitle = document.createElement("div");
      categoryTitle.className = "header-dropdown-header";
      categoryTitle.innerHTML = `<h3 class="header-dropdown-title">${this.escapeHtml(
        categoryData.category,
      )}</h3>`;
      frag.appendChild(categoryTitle);

      const contentDiv = document.createElement("div");
      contentDiv.className = "header-dropdown-content search-results-list";

      categoryData.items.forEach((item) => {
        const resultItem = document.createElement("a");
        resultItem.href = item.url;
        resultItem.className = "header-dropdown-item header-search-result-item";
        resultItem.setAttribute("data-type", item.type);

        // Do not attach many listeners; delegate instead
        let iconHtml = "";
        if (item.avatar) {
          iconHtml = `<img src="${this.escapeHtml(
            item.avatar,
          )}" alt="${this.escapeHtml(item.title)}" class="search-avatar" />`;
        } else if (item.initials) {
          iconHtml = `<div class="search-initials">${this.escapeHtml(
            item.initials,
          )}</div>`;
        } else {
          iconHtml = `<i class="${this.escapeHtml(
            item.icon || "fas fa-search",
          )} search-icon"></i>`;
        }

        const highlightedTitle = this.highlightMatch(query, item.title || "");
        const highlightedSubtitle = this.highlightMatch(
          query,
          item.subtitle || "",
        );

        resultItem.innerHTML = `
          <div class="search-icon-wrapper">
            ${iconHtml}
          </div>
          <div class="header-notification-details">
            <p class="header-notification-text">${highlightedTitle}</p>
            <p class="header-notification-time">${highlightedSubtitle}</p>
          </div>
        `;

        contentDiv.appendChild(resultItem);
      });

      frag.appendChild(contentDiv);
    });

    this.resultsContainer.appendChild(frag);
    this.showResults();
  }

  getSpellingSuggestion(query) {
    const commonCorrections = {
      wokspace: "workspace",
      worksapce: "workspace",
      meating: "meeting",
      seting: "settings",
      calender: "calendar",
      profil: "profile",
    };

    return commonCorrections[query.toLowerCase()] || null;
  }

  saveToHistory(query) {
    if (query.length < 2) return;

    // remove existing duplicate
    this.searchHistory = this.searchHistory.filter(
      (item) => item.query.toLowerCase() !== query.toLowerCase(),
    );

    // add to beginning
    this.searchHistory.unshift({
      query: query,
      timestamp: new Date().toISOString(),
    });

    // keep 10 items
    if (this.searchHistory.length > 10) {
      this.searchHistory = this.searchHistory.slice(0, 10);
    }

    localStorage.setItem("searchHistory", JSON.stringify(this.searchHistory));
  }

  // Delete a single recent search by index
  async deleteRecentIndex(index) {
    if (index == null) return;
    const entry = this.searchHistory[index];
    if (!entry) return;

    // Optimistic local removal
    this.searchHistory.splice(index, 1);
    localStorage.setItem("searchHistory", JSON.stringify(this.searchHistory));
    this.showRecentSearches();

    // Try to delete server-side (if API available)
    try {
      const res = await fetch("/api/v1/search/history", {
        method: "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: entry.query }),
      });
      // OK if 200/204, otherwise ignore (server-side is optional)
      if (!res.ok)
        console.warn("Server delete failed for search entry", entry.query);
    } catch (err) {
      console.warn("Failed to delete search entry on server:", err);
    }
  }

  clearHistory() {
    this.searchHistory = [];
    localStorage.removeItem("searchHistory");
    this.showRecentSearches();
  }

  showResults() {
    if (this.resultsContainer) {
      this.resultsContainer.style.display = "block";
      // ensure scrollable area is enabled and has sensible max-height (in case CSS didn't load)
      this.resultsContainer.style.overflowY =
        this.resultsContainer.style.overflowY || "auto";
      this.resultsContainer.style.maxHeight =
        this.resultsContainer.style.maxHeight || "320px";
      requestAnimationFrame(() => {
        this.resultsContainer.style.opacity = "1";
        this.resultsContainer.style.transform = "translateY(0)";
      });
    }
  }

  hideResults() {
    if (this.resultsContainer) {
      this.resultsContainer.style.opacity = "0";
      this.resultsContainer.style.transform = "translateY(-10px)";
      setTimeout(() => {
        this.resultsContainer.style.display = "none";
      }, 200);
    }
  }

  showError(message) {
    if (!this.resultsContainer) return;
    this.resultsContainer.innerHTML = `
      <div class="header-search-error">
        <i class="fas fa-exclamation-triangle"></i>
        <p>${message}</p>
        <button class="retry-btn">${t(
          "user_dashboard.global_search.retry",
          "Retry",
        )}</button>
      </div>
    `;

    this.showResults();
  }

  // Delegated click handler for results and recent/popular items
  _onResultsClick(e) {
    const deleteBtn = e.target.closest && e.target.closest(".delete-recent");
    if (deleteBtn) {
      e.stopPropagation();
      const idx = Number(deleteBtn.dataset.index);
      this.deleteRecentIndex(idx);
      return;
    }

    const recent = e.target.closest && e.target.closest(".recent-search");
    if (recent) {
      const idx = Number(recent.dataset.index);
      const query = this.searchHistory[idx]?.query;
      if (query) {
        this.searchInput.value = query;
        this.performSearch(query);
      }
      return;
    }

    const popular = e.target.closest && e.target.closest(".popular-search");
    if (popular) {
      const idx = Number(popular.dataset.index);
      const query = (popular.query || popular.textContent || "").trim();
      // fallback: read from inside
      if (!query) {
        const txt =
          popular.querySelector &&
          popular.querySelector(".header-notification-text");
        if (txt) query = txt.textContent.trim();
      }
      if (query) {
        this.searchInput.value = query;
        this.performSearch(query);
      }
      return;
    }

    const resultItem =
      e.target.closest && e.target.closest(".header-search-result-item");
    if (resultItem) {
      // Close UI immediately
      this.hideResults();
      this.searchInput.value = "";

      // If left click without modifier, do a direct navigation via JS to ensure immediate redirect
      if (!e.metaKey && !e.ctrlKey && e.button === 0) {
        const href = resultItem.getAttribute("href");
        if (href) {
          // small delay to allow UI to close smoothly
          setTimeout(() => (window.location.href = href), 10);
          e.preventDefault();
        }
      }
    }
  }
}

// Export explicit init/destroy for EnhancedSearch so Page lifecycle controls it
let _enhancedSearchInstance = null;
export function initializeEnhancedSearch() {
  if (_enhancedSearchInstance) return _enhancedSearchInstance;
  _enhancedSearchInstance = new EnhancedSearch();
  window.enhancedSearch = _enhancedSearchInstance;
  return _enhancedSearchInstance;
}

export function destroyEnhancedSearch() {
  try {
    if (
      _enhancedSearchInstance &&
      typeof _enhancedSearchInstance.destroy === "function"
    ) {
      _enhancedSearchInstance.destroy();
    }
  } catch (e) {}
  _enhancedSearchInstance = null;
  try {
    delete window.enhancedSearch;
  } catch (e) {}
}

// legacy alias
if (typeof window !== "undefined")
  window.initializeEnhancedSearch = initializeEnhancedSearch;
