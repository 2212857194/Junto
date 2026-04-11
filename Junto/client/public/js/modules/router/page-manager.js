import BasePage from "./base-page.js";

class PageManager {
  constructor() {
    this.registered = new Map();
    this.current = null;
    this.container = null;
    this.fallback = true; // allow fallback fetch for unregistered pages

    // Bind popstate
    window.addEventListener("popstate", (e) => {
      const state = e.state || {};
      if (state.pageName) {
        this.navigate(state.pageName, { url: state.url, replace: true });
      } else if (state.url) {
        // fallback to fetch by url
        this.navigateByUrl(state.url, { replace: true });
      }
    });
  }

  getMainContainer() {
    const ids = [
      "dashboard-content",
      "dashboard-content-wrapper",
      "main-content-container",
      "main-content",
      "chat-main-content",
    ];

    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) {
        this.container = el;
        return el;
      }
    }

    // last fallback: first element with class "dashboard-main" or "dashboard-content"
    const fallback =
      document.querySelector(".dashboard-main") ||
      document.querySelector(".dashboard-content");
    if (fallback) {
      this.container = fallback;
      return fallback;
    }

    return null;
  }

  register(name, PageClass) {
    if (!name || !PageClass) return;
    this.registered.set(name, PageClass);
  }

  async navigate(name, params = {}) {
    const container = this.getMainContainer();
    if (!container) {
      console.error("PageManager: No container for mounting pages");
      return false;
    }

    // Clean current component right away (global cleanup hook)
    if (typeof window.cleanupCurrentComponent === "function") {
      try {
        window.cleanupCurrentComponent();
      } catch (e) {
        console.warn("cleanupCurrentComponent threw", e);
      }
    }

    // Prevent remounting the same named page while it's active
    if (
      this.current &&
      this.current.name &&
      this.current.name === name &&
      this.current.isMounted
    ) {
      return this.current;
    }

    // Destroy current page
    if (this.current && typeof this.current.destroy === "function") {
      try {
        await this.current.destroy();
      } catch (e) {
        console.warn("Error destroying previous page", e);
      }
    }

    const PageClass = this.registered.get(name);
    if (PageClass) {
      // If the current page is already an instance of this PageClass, avoid remounting
      if (this.current && this.current.constructor === PageClass) {
        console.log(
          "PageManager: page already mounted, skipping remount for:",
          name,
        );
        return this.current;
      }

      console.log("PageManager: creating page instance for:", name);
      let page;
      try {
        page = new PageClass();
      } catch (err) {
        console.error("PageManager: failed to construct page:", name, err);
        return false;
      }

      this.current = page;

      try {
        console.log("PageManager: calling mount for:", name);
        await page.mount(container, params);
      } catch (err) {
        console.error("PageManager: page.mount threw for:", name, err);
        // attempt to render a friendly error into container
        try {
          if (container) {
            container.innerHTML = `<div class="empty-state"><h3>Failed to load page: ${name}</h3><p>See console for details.</p></div>`;
          }
        } catch (e) {}
        return false;
      }

      // push state so back/forward works
      if (!params.replace)
        history.pushState(
          { pageName: name, url: params.url || window.location.pathname },
          "",
          params.url || window.location.pathname,
        );

      return page;
    }

    // No registered page: fallback to legacy fetch
    if (this.fallback && params.url) {
      return await this.navigateByUrl(params.url, params);
    }

    console.warn("PageManager: page not found and no fallback available", name);
  }

  async navigateByUrl(url, params = {}) {
    // fallback behavior: fetch HTML fragment (safe mode)
    const container = this.getMainContainer();
    if (!container) {
      console.error(
        "PageManager.navigateByUrl: no container to mount fetched content",
      );
      return false;
    }

    // cleanup
    if (typeof window.cleanupCurrentComponent === "function")
      window.cleanupCurrentComponent();

    try {
      // Avoid using fetch for OAuth redirect endpoints (they redirect to external providers and trigger CORS/preflight
      // issues). Use a hard navigation so the browser follows the external redirect normally.
      if (
        typeof url === "string" &&
        url.startsWith("/api/v1/calendar/google/auth")
      ) {
        window.location.href = url;
        return true;
      }

      const response = await fetch(url, {
        method: "GET",
        headers: { "X-Requested-With": "XMLHttpRequest" },
        credentials: "include",
      });

      if (!response.ok) {
        if (response.status === 401) {
          window.location.href = "/auth/login";
          return;
        }
        throw new Error(`HTTP ${response.status}`);
      }

      const html = await response.text();
      const tempDiv = document.createElement("div");
      tempDiv.innerHTML = html;

      // Extract scripts and remove them to avoid immediate execution
      const scripts = Array.from(tempDiv.querySelectorAll("script"));
      scripts.forEach((s) => s.remove());

      // Insert cleaned HTML
      container.innerHTML = tempDiv.innerHTML;

      // Helper to check if a script with same src is already on the page
      const scriptAlreadyLoaded = (srcAttr) => {
        if (!srcAttr) return false;
        try {
          const resolved = new URL(srcAttr, window.location.href).href;
          return Array.from(document.scripts).some((sc) => {
            const scSrc = sc.getAttribute("src") || sc.src || "";
            if (!scSrc) return false;
            try {
              const scResolved = new URL(scSrc, window.location.href).href;
              return scResolved === resolved;
            } catch (e) {
              return scSrc === srcAttr;
            }
          });
        } catch (e) {
          return Array.from(document.scripts).some(
            (sc) => sc.getAttribute("src") === srcAttr || sc.src === srcAttr,
          );
        }
      };

      // Execute module scripts by dynamic import when possible (safer)
      for (const s of scripts) {
        try {
          const type = s.type || "";

          if (
            s.src &&
            (type === "module" || s.getAttribute("type") === "module")
          ) {
            // Validate fetched resource before executing to avoid importing HTML
            try {
              const resp = await fetch(s.src, { credentials: "include" });
              if (!resp.ok) {
                console.error(
                  `Module fetch failed for ${s.src}: HTTP ${resp.status}`,
                );
                continue;
              }

              const ct = resp.headers.get("content-type") || "";
              const text = await resp.text();

              if (ct.includes("text/html") || text.trim().startsWith("<")) {
                console.error(
                  `Module at ${s.src} returned HTML (status ${resp.status}). This indicates a missing file, redirect, or server route collision.`,
                );
                continue;
              }

              // If the same script is already present on the page, skip adding it again
              if (scriptAlreadyLoaded(s.getAttribute("src"))) {
                continue;
              }

              // Create a module script tag so that relative imports resolve correctly
              await new Promise((resolve, reject) => {
                const moduleScript = document.createElement("script");
                moduleScript.type = "module";
                moduleScript.src = s.getAttribute("src");
                moduleScript.setAttribute("data-loaded-script", "true");
                moduleScript.onload = () => resolve(true);
                moduleScript.onerror = (err) => reject(err);
                document.body.appendChild(moduleScript);
              });

              continue;
            } catch (impErr) {
              console.error("Error loading module script:", s.src, impErr);
              continue;
            }
          }

          if (
            !s.src &&
            (type === "module" || s.getAttribute("type") === "module")
          ) {
            // inline module: ensure it's not accidental HTML and inject it as a module script
            const text = s.textContent || "";
            if (text.trim().startsWith("<")) {
              console.error(
                "Inline module script appears to contain HTML; skipping",
              );
              continue;
            }

            try {
              await new Promise((resolve, reject) => {
                const moduleScript = document.createElement("script");
                moduleScript.type = "module";
                moduleScript.textContent = text;
                moduleScript.setAttribute("data-loaded-script", "true");
                moduleScript.onload = () => resolve(true);
                moduleScript.onerror = (err) => reject(err);
                document.body.appendChild(moduleScript);
                // resolve on next tick for inline scripts (onload may not fire)
                setTimeout(() => resolve(true), 0);
              });
            } catch (e) {
              console.error("Error injecting inline module script:", e);
            }

            continue;
          }

          // Non-module scripts: but detect inline module-like scripts first
          if (!s.src) {
            const text = s.textContent || "";
            // If it looks like ES module code (imports/exports) but was placed without type=module, treat it as module
            if (/\b(import|export)\b/.test(text) || /\bimport\(/.test(text)) {
              try {
                const moduleScript = document.createElement("script");
                moduleScript.type = "module";
                moduleScript.textContent = text;
                moduleScript.setAttribute("data-loaded-script", "true");
                document.body.appendChild(moduleScript);
                continue;
              } catch (e) {
                console.error("Error injecting inline module script", e);
              }
            }
          }

          if (s.src) {
            if (scriptAlreadyLoaded(s.getAttribute("src"))) {
              // Already loaded statically; skip
              continue;
            }
          }

          const classic = document.createElement("script");
          if (s.src) classic.src = s.getAttribute("src");
          else classic.textContent = s.textContent;
          classic.setAttribute("data-loaded-script", "true");
          document.body.appendChild(classic);
        } catch (e) {
          console.error("Error executing script during fallback load", e);
        }
      }

      if (!params.replace)
        history.pushState(
          { pageName: params.componentName || null, url },
          "",
          url,
        );

      return true;
    } catch (err) {
      console.error("PageManager.navigateByUrl failed", err);
      return false;
    }
  }
}

export { PageManager };
const pageManager = new PageManager();
export default pageManager;
window.pageManager = pageManager;
