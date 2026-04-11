// D:\Junto-project\Junto\client\public\js\modules\profile.js

import {
  showToast,
  showError,
  showSuccess,
} from "/js/components/ui/toast-notifications.mjs";
import { t } from "./helpers.js";

let currentProfile = {};

export function initProfilePage() {
  console.log("✅ Profile Page Initializing");

  fetchProfileData();
  setupAvatarChange(); // تأكد من أن هذه الدالة تُستدعى
  setupBannerUpload();
  setupSectionEdit();
  setupAccountDeletion();
  setupPasswordChange();
  setupSignoutAll();
}

async function fetchProfileData() {
  try {
    console.log("🔄 Fetching profile data...");

    if (window.DASHBOARD_DATA?.profile) {
      console.log("✅ Using cached profile data");
      currentProfile = window.DASHBOARD_DATA.profile;
      populateProfileData(currentProfile);
      return;
    }

    const response = await fetch("/api/users/profile");
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

    const data = await response.json();
    console.log("📥 Profile API response:", data);

    if (data.success) {
      currentProfile = data.profile;
      populateProfileData(currentProfile);

      if (window.DASHBOARD_DATA) {
        window.DASHBOARD_DATA.profile = currentProfile;
      }
    } else {
      showError("Failed to load profile data");
    }
  } catch (error) {
    console.error("❌ Error fetching profile:", error);
    showError("Error loading profile data");
  }
}

function populateProfileData(profile) {
  const avatarImg = document.querySelector(".user-profile-avatar");
  if (avatarImg && profile.avatar_url) {
    avatarImg.src = profile.avatar_url;
  }

  const bannerImg = document.querySelector(".user-profile-banner-image");
  if (bannerImg && profile.banner_url) {
    bannerImg.src = profile.banner_url;
  }

  updateElementText(".user-profile-name", profile.full_name || "User");
  updateElementText(
    ".user-profile-job-title",
    profile.job_title || "Not specified",
  );

  console.log("✅ Profile data populated");
}

function updateElementText(selector, value) {
  const element = document.querySelector(selector);
  if (element) {
    element.textContent = value;
  }
}

function setupAvatarChange() {
  const avatarContainer = document.querySelector(
    ".user-profile-avatar-container",
  );
  const avatarModal = document.querySelector(".user-profile-avatar-modal");

  if (!avatarContainer) {
    console.error("❌ Avatar container not found");
    return;
  }

  if (!avatarModal) {
    console.error("❌ Avatar modal not found");
    return;
  }

  console.log("✅ Avatar elements found");

  // إضافة متغير لتتبع حالة المودال
  let isModalOpen = false;

  // إصلاح: النقر على الصورة الرمزية
  avatarContainer.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation(); // منع انتشار الحدث

    console.log("🖱️ Avatar container clicked");

    // تبديل حالة المودال
    if (!isModalOpen) {
      // إظهار المودال
      avatarModal.classList.add("show");
      avatarModal.style.display = "block";

      // وضع المودال في المكان الصحيح
      const rect = avatarContainer.getBoundingClientRect();
      avatarModal.style.position = "absolute";
      avatarModal.style.top = `${rect.bottom + 10}px`;
      avatarModal.style.left = `${rect.left}px`;
      avatarModal.style.zIndex = "1000";

      isModalOpen = true;
      console.log("📱 Modal shown");
    } else {
      // إخفاء المودال
      avatarModal.classList.remove("show");
      avatarModal.style.display = "none";
      isModalOpen = false;
      console.log("📱 Modal hidden");
    }
  });

  // منع إغلاق المودال عند النقر داخله
  avatarModal.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  // إغلاق المودال عند النقر خارجها
  document.addEventListener("click", (e) => {
    if (
      isModalOpen &&
      !avatarModal.contains(e.target) &&
      !avatarContainer.contains(e.target)
    ) {
      avatarModal.classList.remove("show");
      avatarModal.style.display = "none";
      isModalOpen = false;
      console.log("📱 Modal hidden by outside click");
    }
  });

  // إصلاح: النقر على خيارات الصور
  const avatarOptions = document.querySelectorAll(".avatar-option");
  console.log(`📸 Found ${avatarOptions.length} avatar options`);

  avatarOptions.forEach((option, index) => {
    option.addEventListener("click", async (e) => {
      e.stopPropagation();
      const newAvatarUrl = option.src;
      console.log(`🖼️ Avatar ${index + 1} selected:`, newAvatarUrl);

      try {
        const response = await fetch("/api/users/profile", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          credentials: "include",
          body: JSON.stringify({ avatar_url: newAvatarUrl }),
        });

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }

        const result = await response.json();
        if (result.success) {
          const avatarImg = document.querySelector(".user-profile-avatar");
          if (avatarImg) {
            avatarImg.src = newAvatarUrl;
          }
          avatarModal.classList.remove("show");
          avatarModal.style.display = "none";
          isModalOpen = false;
          showSuccess(
            t(
              "user_dashboard.profile.avatar_updated",
              "تم تحديث الصورة الرمزية بنجاح",
            ),
          );

          if (window.DASHBOARD_DATA?.profile) {
            window.DASHBOARD_DATA.profile.avatar_url = newAvatarUrl;
          }
        } else {
          showError(
            result.message ||
              t(
                "user_dashboard.profile.avatar_update_failed",
                "فشل تحديث الصورة",
              ),
          );
        }
      } catch (error) {
        console.error("Error updating avatar:", error);
        showError(
          t(
            "user_dashboard.profile.avatar_update_error",
            "حدث خطأ أثناء تحديث الصورة",
          ),
        );
      }
    });
  });

  // إصلاح: زر رفع صورة مخصصة
  const avatarUploadBtn = document.querySelector(".avatar-upload-btn");
  if (avatarUploadBtn) {
    avatarUploadBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "image/*";

      fileInput.addEventListener("change", async function () {
        if (this.files && this.files[0]) {
          const formData = new FormData();
          formData.append("avatar", this.files[0]);

          try {
            const response = await fetch("/api/users/upload-avatar", {
              method: "POST",
              body: formData,
              credentials: "include",
            });

            const result = await response.json();
            if (result.success) {
              const avatarImg = document.querySelector(".user-profile-avatar");
              if (avatarImg && result.avatar_url) {
                avatarImg.src = result.avatar_url;
              }
              avatarModal.classList.remove("show");
              avatarModal.style.display = "none";
              isModalOpen = false;
              showSuccess(
                t(
                  "user_dashboard.profile.avatar_upload_success",
                  "تم رفع الصورة بنجاح",
                ),
              );

              if (window.DASHBOARD_DATA?.profile) {
                window.DASHBOARD_DATA.profile.avatar_url = result.avatar_url;
              }
            } else {
              showError(
                result.message ||
                  t(
                    "user_dashboard.profile.avatar_upload_failed",
                    "فشل رفع الصورة",
                  ),
              );
            }
          } catch (error) {
            console.error("Error uploading avatar:", error);
            showError(
              t(
                "user_dashboard.profile.avatar_upload_error",
                "حدث خطأ أثناء رفع الصورة",
              ),
            );
          }
        }
      });

      fileInput.click();
    });
  }
}

function refreshSectionEvents() {
  console.log("🔄 Refreshing section events");

  // إزالة الأحداث القديمة وإعادة إضافتها
  const editButtons = document.querySelectorAll(".section-edit-btn");

  editButtons.forEach((button) => {
    const newButton = button.cloneNode(true);
    button.parentNode.replaceChild(newButton, button);
  });

  // إعادة إعداد أحداث التعديل
  setupSectionEdit();

  // إعادة إعداد أحداث تغيير كلمة المرور
  setupPasswordChange();

  console.log("✅ Section events refreshed");
}

function setupBannerUpload() {
  const uploadCoverBtn = document.querySelector(
    ".user-profile-upload-cover-btn",
  );

  if (!uploadCoverBtn) {
    console.warn("⚠️ Banner upload button not found");
    return;
  }

  uploadCoverBtn.addEventListener("click", () => {
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";

    fileInput.addEventListener("change", async function () {
      if (this.files && this.files[0]) {
        const formData = new FormData();
        formData.append("banner", this.files[0]);

        try {
          const response = await fetch("/api/users/upload-banner", {
            method: "POST",
            body: formData,
            credentials: "include",
          });

          const result = await response.json();
          if (result.success) {
            const bannerImg = document.querySelector(
              ".user-profile-banner-image",
            );

            // استخدم المسار الكامل
            const bannerUrl = result.full_banner_url || result.banner_url;
            bannerImg.src = bannerUrl;

            showSuccess(
              t(
                "user_dashboard.profile.banner_updated_success",
                "تم تحديث صورة البانر بنجاح",
              ),
            );

            if (window.DASHBOARD_DATA?.profile) {
              window.DASHBOARD_DATA.profile.banner_url = bannerUrl;
            }
          } else {
            showError(
              result.message ||
                t(
                  "user_dashboard.profile.banner_update_failed",
                  "فشل تحديث صورة البانر",
                ),
            );
          }
        } catch (error) {
          console.error("Error uploading banner:", error);
          showError(
            t(
              "user_dashboard.profile.banner_upload_error",
              "حدث خطأ أثناء رفع صورة البانر",
            ),
          );
        }
      }
    });

    fileInput.click();
  });
}

function setupSectionEdit() {
  const editButtons = document.querySelectorAll(".section-edit-btn");

  editButtons.forEach((button) => {
    button.addEventListener("click", function () {
      const sectionName = this.getAttribute("data-section");
      const section = this.closest(".user-profile-section");
      const sectionContent = section.querySelector(".section-content");
      const sectionHeader = section.querySelector(".section-header");

      if (section.classList.contains("edit-mode")) {
        return;
      }

      const originalContent = sectionContent.innerHTML;
      section.setAttribute("data-original-content", originalContent);

      section.classList.add("edit-mode");
      convertToEditMode(sectionContent, sectionName);

      button.style.display = "none";

      const actionsHTML = `
        <div class="section-actions">
          <button class="section-save-btn" data-section="${sectionName}">
            <i class="fas fa-check"></i> Save
          </button>
          <button class="section-cancel-btn" data-section="${sectionName}">
            <i class="fas fa-times"></i> Cancel
          </button>
        </div>
      `;

      if (!sectionHeader.querySelector(".section-actions")) {
        sectionHeader.insertAdjacentHTML("beforeend", actionsHTML);

        setupSaveButton(section, sectionName);
        setupCancelButton(section);
      }
    });
  });
}

function setupSaveButton(section, sectionName) {
  const saveBtn = section.querySelector(".section-save-btn");

  const newSaveBtn = saveBtn.cloneNode(true);
  saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);

  newSaveBtn.addEventListener(
    "click",
    async function (e) {
      e.preventDefault();
      e.stopPropagation();

      if (this.disabled) return;
      this.disabled = true;

      try {
        await saveSection(section, sectionName);
      } finally {
        this.disabled = false;
      }
    },
    { once: false },
  );
}

function setupCancelButton(section) {
  const cancelBtn = section.querySelector(".section-cancel-btn");

  const newCancelBtn = cancelBtn.cloneNode(true);
  cancelBtn.parentNode.replaceChild(newCancelBtn, cancelBtn);

  newCancelBtn.addEventListener(
    "click",
    function (e) {
      e.preventDefault();
      e.stopPropagation();

      const sectionContent = section.querySelector(".section-content");
      const originalContent = section.getAttribute("data-original-content");
      const sectionHeader = section.querySelector(".section-header");
      const editBtn = sectionHeader.querySelector(".section-edit-btn");

      if (originalContent) {
        sectionContent.innerHTML = originalContent;
      }

      section.classList.remove("edit-mode");

      const actionsDiv = sectionHeader.querySelector(".section-actions");
      if (actionsDiv) {
        actionsDiv.remove();
      }

      if (editBtn) {
        editBtn.style.display = "inline-flex";
      }

      section.removeAttribute("data-original-content");
    },
    { once: true },
  );
}

function convertToEditMode(sectionContent, sectionName) {
  console.log(`🔄 Converting ${sectionName} to edit mode`);

  if (sectionName === "bio") {
    // إصلاح: البحث عن نص البيو في الهيكل الصحيح
    let bioText = "";

    // حاول الحصول على النص بطرق مختلفة
    const bioTextElement = sectionContent.querySelector(".bio-text");
    if (bioTextElement) {
      bioText = bioTextElement.textContent.trim();
    } else {
      // إذا لم يكن هناك عنصر .bio-text، حاول الحصول على النص من الـ wrapper
      const bioWrapper = sectionContent.querySelector(".bio-content-wrapper");
      if (bioWrapper) {
        bioText = bioWrapper.textContent.trim();
      } else {
        // إذا لم يكن هناك wrapper، خذ النص مباشرة من الـ section
        bioText = sectionContent.textContent.trim();
      }
    }

    console.log(`📝 Bio text found: ${bioText.substring(0, 50)}...`);

    const inputHTML = `
      <div class="bio-edit-container">
        <textarea class="edit-textarea" rows="6" placeholder="اكتب نبذة عنك..." 
                  style="width: 100%; padding: 12px; border: 1px solid #e5e7eb; 
                         border-radius: 8px; font-family: inherit; font-size: 14px;">
          ${bioText}
        </textarea>
        <small class="edit-hint" style="color: #6b7280; display: block; margin-top: 8px;">
          يمكنك كتابة نبذة مختصرة عن نفسك وخبراتك
        </small>
      </div>
    `;

    sectionContent.innerHTML = inputHTML;
    return;
  }

  // بقية الكود لتحويل الأقسام الأخرى
  const infoItems = sectionContent.querySelectorAll(".info-item");

  console.log(`📋 Found ${infoItems.length} info items in ${sectionName}`);

  infoItems.forEach((item, index) => {
    const label = item.querySelector("label")?.textContent.trim();
    const valueSpan = item.querySelector(".info-value");

    if (!valueSpan) return;

    const currentValue = valueSpan.textContent.trim();
    console.log(`🏷️ Item ${index + 1}: ${label} = ${currentValue}`);

    // تخطي حقول البريد الإلكتروني وكلمة المرور
    if (label && (label.includes("Email") || label.includes("البريد"))) {
      valueSpan.style.color = "#6b7280";
      return;
    }

    if (label && (label.includes("Password") || label.includes("كلمة"))) {
      return;
    }

    let inputHTML = "";

    if (sectionName === "account-settings") {
      if (label && (label.includes("Status") || label.includes("الحالة"))) {
        inputHTML = `
          <select class="edit-select" style="padding: 8px; border: 1px solid #e5e7eb; border-radius: 6px; width: 100%;">
            <option value="متاح" ${
              currentValue === "متاح" ? "selected" : ""
            }>متاح</option>
            <option value="مشغول" ${
              currentValue === "مشغول" ? "selected" : ""
            }>مشغول</option>
            <option value="غير متصل" ${
              currentValue === "غير متصل" ? "selected" : ""
            }>غير متصل</option>
          </select>
        `;
      } else if (
        label &&
        (label.includes("Privacy") || label.includes("الخصوصية"))
      ) {
        inputHTML = `
          <select class="edit-select" style="padding: 8px; border: 1px solid #e5e7eb; border-radius: 6px; width: 100%;">
            <option value="public" ${
              currentValue.toLowerCase().includes("public") ? "selected" : ""
            }>Public</option>
            <option value="private" ${
              currentValue.toLowerCase().includes("private") ? "selected" : ""
            }>Private</option>
            <option value="friends" ${
              currentValue.toLowerCase().includes("friends") ? "selected" : ""
            }>Friends</option>
          </select>
        `;
      } else {
        inputHTML = `<input type="text" class="edit-input" value="${currentValue}" 
                         placeholder="${label}" style="padding: 8px; border: 1px solid #e5e7eb; border-radius: 6px; width: 100%;" />`;
      }
    } else {
      if (label && (label.includes("Phone") || label.includes("الهاتف"))) {
        inputHTML = `<input type="tel" class="edit-input" value="${currentValue}" 
                         placeholder="${label}" style="padding: 8px; border: 1px solid #e5e7eb; border-radius: 6px; width: 100%;" />`;
      } else if (
        label &&
        (label.includes("Website") || label.includes("الموقع"))
      ) {
        inputHTML = `<input type="url" class="edit-input" value="${currentValue}" 
                         placeholder="https://..." style="padding: 8px; border: 1px solid #e5e7eb; border-radius: 6px; width: 100%;" />`;
      } else {
        inputHTML = `<input type="text" class="edit-input" value="${currentValue}" 
                         placeholder="${label}" style="padding: 8px; border: 1px solid #e5e7eb; border-radius: 6px; width: 100%;" />`;
      }
    }

    valueSpan.innerHTML = inputHTML;
  });
}

function restoreSectionView(section, sectionName, profileData) {
  console.log(`🔄 Restoring ${sectionName} view`);

  const sectionContent = section.querySelector(".section-content");

  if (!sectionContent) {
    console.error("❌ Section content not found");
    return;
  }

  if (sectionName === "personal-info") {
    sectionContent.innerHTML = `
      <div class="info-row">
        <div class="info-item">
          <label>Full Name</label>
          <span class="info-value">${
            profileData.full_name || "Not provided"
          }</span>
        </div>
        <div class="info-item">
          <label>Email</label>
          <span class="info-value">${
            profileData.email || "Not available"
          }</span>
          <small class="info-note">Email cannot be changed</small>
        </div>
      </div>
      <div class="info-row">
        <div class="info-item">
          <label>Phone Number</label>
          <span class="info-value">${
            profileData.phone_number || "Not provided"
          }</span>
        </div>
        <div class="info-item">
          <label>Location</label>
          <span class="info-value">${
            profileData.location || "Not specified"
          }</span>
        </div>
      </div>
      <div class="info-row">
        <div class="info-item">
          <label>Job Title</label>
          <span class="info-value">${
            profileData.job_title || "Not specified"
          }</span>
        </div>
        <div class="info-item">
          <label>Website</label>
          <span class="info-value">${
            profileData.web_profile_link || "Not provided"
          }</span>
        </div>
      </div>
    `;
  } else if (sectionName === "bio") {
    sectionContent.innerHTML = `
      <div class="bio-content-wrapper">
        <p class="bio-text">${profileData.bio || "No bio added yet."}</p>
      </div>
    `;
  } else if (sectionName === "account-settings") {
    const privacyValue = profileData.privacy_setting || "public";
    const privacyDisplay =
      privacyValue.charAt(0).toUpperCase() + privacyValue.slice(1);

    sectionContent.innerHTML = `
      <div class="info-row">
        <div class="info-item">
          <label>Preferred Display Name</label>
          <span class="info-value">${
            profileData.preferred_display_name ||
            profileData.full_name ||
            "User"
          }</span>
        </div>
        <div class="info-item">
          <label>Status</label>
          <span class="info-value">${
            profileData.status_custom || profileData.status || "متاح"
          }</span>
        </div>
      </div>
      <div class="info-row">
        <div class="info-item">
          <label>Privacy Setting</label>
          <span class="info-value">${privacyDisplay}</span>
        </div>
        <div class="info-item">
          <label>Password</label>
          <span class="info-value">••••••••</span>
          <button class="change-password-btn">Change</button>
        </div>
      </div>
    `;
  }

  console.log(`✅ ${sectionName} view restored`);
}

async function saveSection(section, sectionName) {
  const sectionContent = section.querySelector(".section-content");
  const editInputs = sectionContent.querySelectorAll(
    ".edit-input, .edit-textarea, .edit-select",
  );

  const updatedData = {};

  console.log(`💾 Saving section: ${sectionName}`);
  console.log(`📝 Found ${editInputs.length} input fields`);

  editInputs.forEach((input, index) => {
    let label = "";
    const infoItem = input.closest(".info-item");

    if (infoItem) {
      const labelElement = infoItem.querySelector("label");
      if (labelElement) {
        label = labelElement.textContent.trim();
      }
    }

    const fieldName = getFieldName(label, sectionName);

    if (fieldName && !input.disabled) {
      updatedData[fieldName] = input.value.trim();
      console.log(
        `📋 Field ${index + 1}: ${fieldName} = ${updatedData[fieldName]}`,
      );
    }
  });

  if (sectionName === "bio") {
    const bioTextarea = sectionContent.querySelector(".edit-textarea");
    if (bioTextarea) {
      updatedData.bio = bioTextarea.value.trim();
      console.log(`📝 Bio text: ${updatedData.bio.substring(0, 50)}...`);
    }
  }

  try {
    console.log("💾 Saving data:", updatedData);

    const response = await fetch("/api/users/profile", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      credentials: "include",
      body: JSON.stringify(updatedData),
    });

    // التحقق من نوع المحتوى
    const contentType = response.headers.get("content-type");
    if (!contentType || !contentType.includes("application/json")) {
      const text = await response.text();
      console.error(
        "❌ Server returned non-JSON response:",
        text.substring(0, 200),
      );
      throw new Error("الرد من السيرفر غير صالح. يرجى المحاولة مرة أخرى.");
    }

    const result = await response.json();
    console.log("✅ Server response:", result);

    if (result.success) {
      showSuccess(
        t("user_dashboard.profile.changes_saved", "تم حفظ التغييرات بنجاح"),
      );

      // تحديث البيانات المحلية
      if (window.DASHBOARD_DATA?.profile) {
        Object.assign(window.DASHBOARD_DATA.profile, updatedData);
      }

      // استعادة عرض القسم مع البيانات المحدثة
      restoreSectionView(
        section,
        sectionName,
        window.DASHBOARD_DATA?.profile || updatedData || currentProfile,
      );

      exitEditMode(section);

      // إعادة تحميل البيانات بعد تأخير بسيط
      setTimeout(() => {
        fetchProfileData();
        refreshSectionEvents(); // إضافة هذا السطر
      }, 300);
    } else {
      showError(
        result.message ||
          t("user_dashboard.profile.save_changes_failed", "فشل حفظ التغييرات"),
      );
    }
  } catch (error) {
    console.error("❌ Error saving section:", error);
    showError(
      t(
        "user_dashboard.profile.save_changes_error",
        "حدث خطأ أثناء حفظ التغييرات. يرجى المحاولة مرة أخرى.",
      ),
    );
  }
}

function getFieldName(label, sectionName) {
  const fieldMapping = {
    "Full Name": "full_name",
    "Phone Number": "phone_number",
    Location: "location",
    "Job Title": "job_title",
    Website: "web_profile_link",
    "Preferred Display Name": "preferred_display_name",
    Status: "status_custom",
    "Privacy Setting": "privacy_setting",
    Bio: "bio",
  };

  return fieldMapping[label] || null;
}

function exitEditMode(section) {
  const sectionHeader = section.querySelector(".section-header");
  const editBtn = sectionHeader.querySelector(".section-edit-btn");
  const actionsDiv = sectionHeader.querySelector(".section-actions");

  section.classList.remove("edit-mode");

  if (actionsDiv) {
    actionsDiv.remove();
  }

  if (editBtn) {
    editBtn.style.display = "inline-flex";
  }

  section.removeAttribute("data-original-content");
}

function updateProfileDisplay(profile) {
  // تحديث الاسم
  const nameElement = document.querySelector(".user-profile-name");
  if (nameElement && profile.full_name) {
    nameElement.textContent = profile.full_name;
  }

  // تحديث المسمى الوظيفي
  const jobTitleElement = document.querySelector(".user-profile-job-title");
  if (jobTitleElement && profile.job_title) {
    jobTitleElement.textContent = profile.job_title;
  }

  // تحديث البيو في العرض
  const bioContent = document.querySelector("#bio-content");
  if (
    bioContent &&
    !bioContent.closest(".user-profile-section").classList.contains("edit-mode")
  ) {
    bioContent.innerHTML = `<p class="bio-text">${
      profile.bio || "No bio added yet."
    }</p>`;
  }

  // تحديث الحقول الأخرى في الأقسام
  updateProfileFields(profile);
}

function updateProfileFields(profile) {
  // تحديث حقول المعلومات الشخصية
  const fields = {
    "Full Name": profile.full_name,
    "Phone Number": profile.phone_number,
    Location: profile.location,
    "Job Title": profile.job_title,
    Website: profile.web_profile_link,
    "Preferred Display Name": profile.preferred_display_name,
    Status: profile.status_custom || profile.status,
    "Privacy Setting": profile.privacy_setting,
  };

  for (const [label, value] of Object.entries(fields)) {
    // استخدام البحث عن نص التسمية (Label)
    const labels = document.querySelectorAll("label");
    const labelElement = Array.from(labels).find((el) =>
      el.textContent.includes(label),
    );

    if (labelElement) {
      const valueSpan = labelElement.nextElementSibling;
      if (valueSpan && valueSpan.classList.contains("info-value")) {
        valueSpan.textContent = value || "Not provided";
      }
    }
  }
}

function setupAccountDeletion() {
  const deleteBtn = document.querySelector(".delete-account-btn");

  if (deleteBtn) {
    const newDeleteBtn = deleteBtn.cloneNode(true);
    deleteBtn.parentNode.replaceChild(newDeleteBtn, deleteBtn);

    newDeleteBtn.addEventListener("click", showDeleteAccountModal);
  } else {
    console.warn("⚠️ Delete account button not found in DOM");
  }
}

async function showDeleteAccountModal() {
  const modal = document.createElement("div");
  modal.className = "delete-modal-overlay";
  modal.innerHTML = `
    <div class="delete-modal">
      <div class="delete-modal-header">
        <i class="fas fa-exclamation-triangle" style="color: #dc2626; font-size: 3rem;"></i>
        <h2>تأكيد حذف الحساب</h2>
      </div>
      <div class="delete-modal-body">
        <p>هل أنت متأكد من رغبتك في حذف حسابك؟</p>
        <p style="color: #dc2626; font-weight: bold;">
          هذا الإجراء لا يمكن التراجع عنه وسيتم حذف جميع بياناتك نهائياً.
        </p>
        <input 
          type="text" 
          id="delete-confirmation-input" 
          placeholder="اكتب 'DELETE' للتأكيد"
          style="width: 100%; padding: 0.75rem; margin-top: 1rem; border: 1px solid #e5e7eb; border-radius: 0.5rem;"
        />
      </div>
      <div class="delete-modal-actions">
        <button class="cancel-delete-btn" style="background: #6b7280; color: white; padding: 0.75rem 1.5rem; border-radius: 0.5rem; border: none; cursor: pointer;">
          إلغاء
        </button>
        <button class="confirm-delete-btn" style="background: #dc2626; color: white; padding: 0.75rem 1.5rem; border-radius: 0.5rem; border: none; cursor: pointer;">
          حذف الحساب
        </button>
      </div>
    </div>
  `;

  const style = document.createElement("style");
  style.textContent = `
    .delete-modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      justify-content: center;
      align-items: center;
      z-index: 10000;
    }
    .delete-modal {
      background: white;
      border-radius: 1rem;
      padding: 2rem;
      max-width: 500px;
      width: 90%;
      box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
    }
    .delete-modal-header {
      text-align: center;
      margin-bottom: 1.5rem;
    }
    .delete-modal-header h2 {
      margin-top: 1rem;
      font-size: 1.5rem;
      color: #1f2937;
    }
    .delete-modal-body {
      margin-bottom: 1.5rem;
      text-align: center;
    }
    .delete-modal-body p {
      margin-bottom: 0.5rem;
      color: #4b5563;
    }
    .delete-modal-actions {
      display: flex;
      gap: 1rem;
      justify-content: center;
    }
  `;
  document.head.appendChild(style);
  document.body.appendChild(modal);

  const cancelBtn = modal.querySelector(".cancel-delete-btn");
  const confirmBtn = modal.querySelector(".confirm-delete-btn");
  const confirmInput = modal.querySelector("#delete-confirmation-input");

  cancelBtn.addEventListener("click", () => {
    modal.remove();
    style.remove();
  });

  confirmBtn.addEventListener("click", async () => {
    if (confirmInput.value.trim().toUpperCase() !== "DELETE") {
      showError(
        t(
          "user_dashboard.profile.confirm_delete_prompt",
          "يرجى كتابة 'DELETE' للتأكيد",
        ),
      );
      return;
    }

    try {
      const response = await fetch("/api/users/profile", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();

      if (result.success) {
        showSuccess(
          t("user_dashboard.profile.account_deleted", "تم حذف الحساب بنجاح"),
        );
        setTimeout(() => {
          window.location.href = "/";
        }, 2000);
      } else {
        showError(
          result.message ||
            t("user_dashboard.profile.account_delete_failed", "فشل حذف الحساب"),
        );
      }
    } catch (error) {
      console.error("❌ Error deleting account:", error);
      showError(
        t(
          "user_dashboard.profile.account_delete_error",
          "حدث خطأ أثناء حذف الحساب",
        ),
      );
    }
  });

  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      modal.remove();
      style.remove();
    }
  });
}

function setupPasswordChange() {
  const changePasswordBtn = document.querySelector(".change-password-btn");

  if (changePasswordBtn) {
    changePasswordBtn.addEventListener("click", () => {
      showToast("ستتم إعادة توجيهك لتغيير كلمة المرور", "info");
    });
  }
}

function setupSignoutAll() {
  const signoutAllBtn = document.querySelector(".signout-all-btn");

  if (signoutAllBtn) {
    signoutAllBtn.addEventListener("click", () => {
      if (confirm("هل أنت متأكد من تسجيل الخروج من جميع الأجهزة؟")) {
        showToast("جاري تسجيل الخروج من جميع الأجهزة...", "info");
        fetch("/api/users/signout-all", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
        })
          .then((r) => r.json())
          .then((result) => {
            if (result && result.success) {
              showSuccess("تم تسجيل الخروج من جميع الأجهزة");
              // reload to reflect session state
              setTimeout(() => window.location.reload(), 800);
            } else {
              showError(
                result?.message || "فشل في تسجيل الخروج من جميع الأجهزة",
              );
            }
          })
          .catch((err) => {
            showError("حدث خطأ أثناء تسجيل الخروج من جميع الأجهزة");
          });
      }
    });
  }
}

// Do NOT auto-initialize on module import. Page classes should call `initProfilePage()` explicitly
// and must call `destroyProfilePage()` during unmount to clean up event listeners.

export function destroyProfilePage() {
  try {
    // Remove DOM event listeners by replacing the root container with a clone (strips listeners)
    const root = document.querySelector(".user-profile-main");
    if (root && root.parentNode) {
      const clone = root.cloneNode(true);
      root.parentNode.replaceChild(clone, root);
    }

    // Remove legacy globals if present
    if (window.initProfilePage) delete window.initProfilePage;
    if (window.personalProfileCleanup) delete window.personalProfileCleanup;
  } catch (e) {
    console.warn("destroyProfilePage failed", e);
  }
}

// Provide a legacy compatibility hook but do not auto-run
if (typeof window !== "undefined") {
  window.personalProfileCleanup = destroyProfilePage;
}
