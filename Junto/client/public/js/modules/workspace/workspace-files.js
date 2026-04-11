export default class WorkspaceFiles {
  constructor(workspaceId) {
    this.workspaceId = workspaceId;
    this.container = document.getElementById("workspace-files-wrapper");
    this.filesContainer =
      this.container.querySelector("#files-container") ||
      document.getElementById("files-container");
    // scope selectors to the container to avoid clashes if multiple instances exist
    this.searchInput =
      this.container.querySelector("#files-search") ||
      this.container.querySelector(".files-search input") ||
      document.getElementById("files-search");
    this.uploadBtn =
      this.container.querySelector("#upload-file-btn") ||
      document.getElementById("upload-file-btn");
    this.fileInput =
      this.container.querySelector("#file-input") ||
      document.getElementById("file-input");
    this.sortSelect =
      this.container.querySelector("#sort-select") ||
      document.getElementById("sort-select");

    this.currentFilter = "all";
    this.searchQuery = "";
    this.files = [];

    this.currentUserId = null;
    this.isOwner = false;
    this._eventsBound = false;
    this._pickerOpen = false;
    this._pickerTimeout = null;
    this._uploadInProgress = false;
    this._currentUploadSig = null;
    this._recentUploads = new Map(); // sig -> timestamp

    this.init();
  }

  async init() {
    this.renderToolbarFilters();
    this.bindEvents();
    await this.resolveUserAndOwner();
    await this.loadFiles();
  }

  async resolveUserAndOwner() {
    try {
      // fetch current user
      const ures = await fetch(`/api/users/current`);
      if (ures.ok) {
        const udata = await ures.json();
        if (udata && udata.id) this.currentUserId = udata.id;
      }

      // fetch workspace to determine owner
      const wres = await fetch(`/api/v1/workspaces/${this.workspaceId}`);
      if (wres.ok) {
        const wdata = await wres.json();
        const workspace = wdata?.workspace;
        if (workspace && this.currentUserId) {
          this.isOwner = workspace.created_by === this.currentUserId;
        }
      }
    } catch (err) {
      console.warn("Could not resolve user/workspace owner:", err);
    }
  }

  renderToolbarFilters() {
    const toolbar = this.container.querySelector(".files-toolbar");
    const filterRow = document.createElement("div");
    filterRow.className = "files-filter-buttons";
    filterRow.style.display = "flex";
    filterRow.style.gap = "8px";
    filterRow.style.alignItems = "center";

    const types = [
      { key: "all", label: "All" },
      { key: "word", label: "Word" },
      { key: "excel", label: "Excel" },
      { key: "powerpoint", label: "PowerPoint" },
      { key: "pdf", label: "PDF" },
    ];

    types.forEach((t) => {
      const btn = document.createElement("button");
      btn.className = "btn btn-secondary file-filter-btn";
      btn.dataset.type = t.key;
      btn.innerText = t.label;
      if (t.key === "all") btn.classList.add("active");
      btn.addEventListener("click", async (e) => {
        this.container
          .querySelectorAll(".file-filter-btn")
          .forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.currentFilter = t.key;
        await this.loadFiles();
      });
      filterRow.appendChild(btn);
    });

    toolbar.insertBefore(filterRow, toolbar.querySelector(".files-actions"));
  }

  bindEvents() {
    if (this._eventsBound) return;

    if (this.searchInput) {
      this.searchInput.addEventListener(
        "input",
        this.debounce(async (e) => {
          this.searchQuery = e.target.value;
          await this.loadFiles();
        }, 300)
      );
    }

    if (this.uploadBtn && this.fileInput) {
      // Use a guarded open to avoid double-opening the native file picker
      this.uploadBtn.addEventListener("click", () => this.openFilePicker());
      this.fileInput.addEventListener("change", (e) =>
        this.handleUploadInput(e)
      );
      // If the input is removed/replaced externally, ensure flag is reset on blur
      this.fileInput.addEventListener("blur", () => {
        clearTimeout(this._pickerTimeout);
        this._pickerOpen = false;
      });
    }

    if (this.sortSelect) {
      this.sortSelect.addEventListener("change", () => this.renderTable());
    }

    this._eventsBound = true;
  }

  async loadFiles() {
    try {
      const qs = new URLSearchParams();
      if (this.currentFilter && this.currentFilter !== "all")
        qs.set("type", this.currentFilter);
      if (this.searchQuery) qs.set("search", this.searchQuery);

      const res = await fetch(
        `/api/v1/workspaces/${this.workspaceId}/files?${qs.toString()}`
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Failed to fetch files");
      this.files = data.files || [];
      this.renderTable();
    } catch (err) {
      console.error(err);
      this.filesContainer.innerHTML = `<div class="empty-state"><h3>Error loading files</h3><p>${err.message}</p></div>`;
    }
  }

  openFilePicker() {
    if (!this.fileInput) return;
    if (this._pickerOpen) return;
    this._pickerOpen = true;
    // click to open native file picker
    this.fileInput.click();
    // safety fallback: reset flag after 3s in case change/blur don't fire
    clearTimeout(this._pickerTimeout);
    this._pickerTimeout = setTimeout(() => {
      this._pickerOpen = false;
    }, 3000);
  }

  formatDate(dateStr) {
    if (!dateStr) return "-";
    const d = new Date(dateStr);
    return d.toLocaleString();
  }

  getIconForCategory(cat) {
    switch (cat) {
      case "word":
        return "📄";
      case "excel":
        return "📊";
      case "powerpoint":
        return "📈";
      case "pdf":
        return "📕";
      default:
        return "📁";
    }
  }

  renderTable() {
    // empty state
    if (!this.files || this.files.length === 0) {
      this.filesContainer.innerHTML = `<div class="empty-state"><i class="fas fa-folder-open fa-2x"></i><h3>No files</h3><p>Use Share to upload files.</p></div>`;
      return;
    }

    // simple sorting
    const sortBy = this.sortSelect?.value || "created_at";
    const files = [...this.files].sort((a, b) => {
      if (sortBy === "file_name") return a.file_name.localeCompare(b.file_name);
      if (sortBy === "file_size")
        return (b.file_size || 0) - (a.file_size || 0);
      return new Date(b.created_at) - new Date(a.created_at);
    });

    const table = document.createElement("table");
    table.className = "files-table";

    // header
    const thead = document.createElement("thead");
    thead.innerHTML = `
      <tr>
        <th>Name</th>
        <th>Upload Date</th>
        <th>Owner</th>
        <th>Last Viewed</th>
        <th>Actions</th>
      </tr>
    `;
    table.appendChild(thead);

    const tbody = document.createElement("tbody");

    files.forEach((f) => {
      const tr = document.createElement("tr");

      const nameTd = document.createElement("td");
      nameTd.className = "file-name-cell";
      const icon = this.getIconForCategory(f.category);
      nameTd.innerHTML = `<span class="file-icon">${icon}</span> <span class="file-name">${f.file_name}</span>`;

      const dateTd = document.createElement("td");
      dateTd.innerText = this.formatDate(f.created_at);

      const ownerTd = document.createElement("td");
      ownerTd.innerText =
        f.uploaded_by_name ||
        f.updated_by_name ||
        f.uploader_profile?.full_name ||
        "Unknown";

      const lastViewedTd = document.createElement("td");
      // Prefer per-user last viewed metadata when available
      const perUserLast =
        f.last_viewed_for_user ||
        (f.last_viewed_map && this.currentUserId
          ? f.last_viewed_map[this.currentUserId]
          : null);
      lastViewedTd.innerText = perUserLast
        ? this.formatDate(perUserLast)
        : f.last_viewed
        ? this.formatDate(f.last_viewed)
        : "-";

      const actionsTd = document.createElement("td");

      const openBtn = document.createElement("button");
      openBtn.className = "btn btn-icon";
      openBtn.title = "Open/Preview";
      openBtn.innerHTML = "<i class='fas fa-eye'></i>";
      openBtn.addEventListener("click", () => this.openPreview(f));

      const downloadBtn = document.createElement("button");
      downloadBtn.className = "btn btn-icon";
      downloadBtn.title = "Download";
      downloadBtn.innerHTML = "<i class='fas fa-download'></i>";
      downloadBtn.addEventListener("click", () => this.downloadFile(f));

      actionsTd.appendChild(openBtn);
      actionsTd.appendChild(downloadBtn);

      // Replace & Delete for uploader or workspace owner — server enforces but hide if not permitted
      const currentUserId =
        this.currentUserId || window?.CURRENT_USER_ID || null;
      const isUploader = currentUserId && f.uploaded_by === currentUserId;
      const isOwner = this.isOwner || window?.IS_WORKSPACE_OWNER || false;

      const replaceBtn = document.createElement("button");
      replaceBtn.className = "btn btn-icon";
      replaceBtn.title = "Replace file";
      replaceBtn.innerHTML = "<i class='fas fa-file-upload'></i>";
      replaceBtn.addEventListener("click", () => this.promptReplace(f));

      const deleteBtn = document.createElement("button");
      deleteBtn.className = "btn btn-icon";
      deleteBtn.title = "Delete file";
      deleteBtn.innerHTML = "<i class='fas fa-trash'></i>";
      deleteBtn.addEventListener("click", () => this.deleteFile(f));

      // show replace/delete when uploader or owner
      if (isUploader || isOwner) {
        actionsTd.appendChild(replaceBtn);
        actionsTd.appendChild(deleteBtn);
      } else {
        const ownerOnlyNote = document.createElement("span");
        ownerOnlyNote.style.marginLeft = "8px";
        ownerOnlyNote.style.color = "var(--color-text-secondary, #777)";
        ownerOnlyNote.innerText = "Uploader-only";
        actionsTd.appendChild(ownerOnlyNote);
      }

      tr.appendChild(nameTd);
      tr.appendChild(dateTd);
      tr.appendChild(ownerTd);
      tr.appendChild(lastViewedTd);
      tr.appendChild(actionsTd);

      tbody.appendChild(tr);
    });

    table.appendChild(tbody);
    this.filesContainer.innerHTML = "";
    this.filesContainer.appendChild(table);
  }

  async openPreview(file) {
    try {
      const resp = await fetch(
        `/api/v1/workspaces/${this.workspaceId}/files/${file.file_id}/preview`
      );
      const data = await resp.json();
      if (!data.success)
        throw new Error(data.error || "Failed to open preview");
      // open in new tab
      window.open(data.url, "_blank");
      // record view (best-effort)
      try {
        await fetch(
          `/api/v1/workspaces/${this.workspaceId}/files/${file.file_id}/view`,
          { method: "POST" }
        );
      } catch (e) {}
    } catch (err) {
      console.error(err);
      alert(err.message || "Failed to open preview");
    }
  }

  async downloadFile(file) {
    try {
      const resp = await fetch(
        `/api/v1/workspaces/${this.workspaceId}/files/${file.file_id}/preview?download=true`
      );
      const data = await resp.json();
      if (!data.success)
        throw new Error(data.error || "Failed to get download link");
      const url = data.url;

      // Open the presigned URL in a new tab. Server should send inline Content-Disposition
      const w = window.open(url, "_blank", "noopener,noreferrer");
      if (!w)
        this.showError &&
          this.showError(
            "Popup blocked. Please allow popups to download the file."
          );
    } catch (err) {
      console.error(err);
      alert(err.message || "Failed to download file");
    }
  }

  async handleUploadInput(e) {
    const f = e.target.files[0];
    if (!f) return;
    // clear picker-open flag so subsequent clicks work normally
    clearTimeout(this._pickerTimeout);
    this._pickerOpen = false;
    const sig = `${f.name}|${f.size}|${f.lastModified}`;

    // if we recently uploaded the same file, ignore duplicate attempts
    const now = Date.now();
    const recentTs = this._recentUploads.get(sig);
    if (recentTs && now - recentTs < 10000) {
      console.debug("WorkspaceFiles: ignoring recent duplicate upload", sig);
      return;
    }

    if (this._uploadInProgress) {
      // If an upload is in progress, only allow another upload if it's a different file
      if (this._currentUploadSig === sig) {
        console.debug(
          "WorkspaceFiles: upload already in progress for same file",
          sig
        );
        return;
      }
    }

    this._uploadInProgress = true;
    this._currentUploadSig = sig;

    const form = new FormData();
    form.append("file", f);
    try {
      // Prepare headers and credentials
      const headers = {};
      const token =
        window.workspaceDashboard &&
        typeof window.workspaceDashboard.getAccessToken === "function"
          ? window.workspaceDashboard.getAccessToken()
          : null;
      if (token) headers["Authorization"] = `Bearer ${token}`;

      // disable upload button while uploading
      if (this.uploadBtn) this.uploadBtn.disabled = true;

      const res = await fetch(`/api/v1/workspaces/${this.workspaceId}/files`, {
        method: "POST",
        body: form,
        headers,
        credentials: "same-origin",
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Upload failed");
      // mark as recently uploaded to avoid duplicates
      this._recentUploads.set(sig, Date.now());
      // schedule expiry
      setTimeout(() => this._recentUploads.delete(sig), 15000);
      await this.loadFiles();
    } catch (err) {
      console.error(err);
      alert(err.message || "Upload failed");
    } finally {
      // Always clear the file input so selecting the same file later triggers `change`
      try {
        if (this.fileInput) this.fileInput.value = null;
      } catch (e) {}
      if (this.uploadBtn) this.uploadBtn.disabled = false;
      this._uploadInProgress = false;
      this._currentUploadSig = null;
    }
  }

  promptReplace(file) {
    const input = document.createElement("input");
    input.type = "file";
    input.addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (!f) {
        try {
          input.remove();
        } catch (e) {}
        return;
      }
      const form = new FormData();
      form.append("file", f);
      try {
        const res = await fetch(
          `/api/v1/workspaces/${this.workspaceId}/files/${file.file_id}/replace`,
          { method: "PUT", body: form }
        );
        const data = await res.json();
        if (!data.success) throw new Error(data.error || "Replace failed");
        await this.loadFiles();
      } catch (err) {
        console.error(err);
        alert(err.message || "Replace failed");
      } finally {
        try {
          input.value = null;
        } catch (e) {}
        try {
          input.remove();
        } catch (e) {}
      }
    });
    input.click();
  }

  async deleteFile(file) {
    if (!confirm(`Delete ${file.file_name}? This cannot be undone.`)) return;
    try {
      const res = await fetch(
        `/api/v1/workspaces/${this.workspaceId}/files/${file.file_id}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Delete failed");
      await this.loadFiles();
    } catch (err) {
      console.error(err);
      alert(err.message || "Delete failed");
    }
  }

  debounce(fn, wait) {
    let t = null;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  }
}
