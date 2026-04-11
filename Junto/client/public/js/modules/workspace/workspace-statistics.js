// client/public/js/modules/workspace/workspace-statistics.js
if (typeof WorkspaceStatistics === "undefined") {
  class WorkspaceStatistics {
    constructor(workspaceId) {
      this.workspaceId = workspaceId;
      this.currentReport = "attendance";
      this.dateRange = "30days";
      this.charts = {};
    }

    async init() {
      try {
        await this.setupEventListeners();
        await this.loadReport(this.currentReport);
      } catch (error) {
        console.error("Failed to initialize workspace statistics:", error);
        this.showError("فشل في تهيئة نظام التقارير");
      }
    }

    async setupEventListeners() {
      // التنقل بين التقارير
      document.querySelectorAll(".stat-nav-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          const reportType = e.currentTarget.dataset.report;
          this.switchReport(reportType);
        });
      });

      // تغيير الفترة الزمنية
      document
        .getElementById("report-period")
        ?.addEventListener("change", (e) => {
          this.dateRange = e.target.value;
          this.loadReport(this.currentReport);
        });

      // تصدير PDF
      document
        .getElementById("export-pdf-btn")
        ?.addEventListener("click", () => {
          this.exportReport("pdf");
        });

      // تصدير Excel
      document
        .getElementById("export-excel-btn")
        ?.addEventListener("click", () => {
          // server supports CSV and PDF; request CSV when user wants Excel-compatible export
          this.exportReport("csv");
        });

      // جدولة التقرير
      document
        .getElementById("schedule-report-btn")
        ?.addEventListener("click", () => {
          this.openScheduleModal();
        });
    }

    async switchReport(reportType) {
      // تحديث التبويب النشط
      document.querySelectorAll(".stat-nav-btn").forEach((btn) => {
        btn.classList.remove("active");
      });
      document
        .querySelector(`[data-report="${reportType}"]`)
        .classList.add("active");

      this.currentReport = reportType;
      await this.loadReport(reportType);
    }

    async loadReport(reportType) {
      const contentContainer = document.getElementById("statistics-content");

      try {
        contentContainer.innerHTML = `
          <div class="report-loading">
            <i class="fas fa-spinner fa-spin"></i>
            <span>جاري تحميل التقرير...</span>
          </div>
        `;

        let html = "";
        let data = null;

        switch (reportType) {
          case "attendance":
            data = await this.fetchAttendanceReport();
            html = this.renderAttendanceReport(data);
            break;
          case "engagement":
            data = await this.fetchEngagementReport();
            html = this.renderEngagementReport(data);
            break;
          case "members":
            data = await this.fetchMembersReport();
            html = this.renderMembersReport(data);
            break;
          case "meetings":
            data = await this.fetchMeetingsReport();
            html = this.renderMeetingsReport(data);
            break;
        }

        contentContainer.innerHTML = html;

        // تهيئة المخططات البيانية
        if (window.Chart) {
          this.initializeCharts(reportType, data);
        }
      } catch (error) {
        console.error(`Error loading ${reportType} report:`, error);
        contentContainer.innerHTML = `
          <div class="report-error">
            <i class="fas fa-exclamation-triangle"></i>
            <h4>فشل في تحميل التقرير</h4>
            <p>${error.message}</p>
            <button class="btn btn-sm btn-secondary" onclick="workspaceStatistics.loadReport('${reportType}')">
              إعادة المحاولة
            </button>
          </div>
        `;
      }
    }

    async fetchAttendanceReport() {
      const response = await fetch(
        `/api/v1/workspaces/${this.workspaceId}/reports/attendance?period=${this.dateRange}`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        },
      );

      if (!response.ok) {
        throw new Error("Failed to fetch attendance report");
      }

      return await response.json();
    }

    renderAttendanceReport(data) {
      const { summary, members, meetings } = data;

      return `
        <div class="attendance-report">
          <div class="report-summary">
            <div class="summary-card">
              <h4>${summary.total_meetings || 0}</h4>
              <p>إجمالي الاجتماعات</p>
            </div>
            <div class="summary-card">
              <h4>${summary.average_attendance || "0%"}%</h4>
              <p>متوسط الحضور</p>
            </div>
            <div class="summary-card">
              <h4>${summary.total_hours || 0}</h4>
              <p>إجمالي ساعات الحضور</p>
            </div>
            <div class="summary-card">
              <h4>${summary.most_active_member || "-"}</h4>
              <p>الأكثر حضوراً</p>
            </div>
          </div>

          <div class="report-charts">
            <div class="chart-container">
              <h4>معدل الحضور الشهري</h4>
              <canvas id="attendance-chart" height="200"></canvas>
            </div>
            <div class="chart-container">
              <h4>توزيع الحضور حسب الأعضاء</h4>
              <canvas id="attendance-distribution-chart" height="200"></canvas>
            </div>
          </div>

          <div class="report-table">
            <h4>تفاصيل حضور الأعضاء</h4>
            <div class="table-responsive">
              <table class="statistics-table">
                <thead>
                  <tr>
                    <th>اسم العضو</th>
                    <th>عدد الاجتماعات</th>
                    <th>حضر</th>
                    <th>غاب</th>
                    <th>معدل الحضور</th>
                    <th>إجمالي الساعات</th>
                    <th>آخر حضور</th>
                  </tr>
                </thead>
                <tbody>
                  ${members
                    .map(
                      (member) => `
                    <tr>
                      <td>
                        <div class="member-info">
                          <img src="${
                            member.avatar ||
                            "/assets/images/avatars/default.svg"
                          }" 
                               alt="${member.name}" class="member-avatar">
                          <span>${member.name}</span>
                        </div>
                      </td>
                      <td>${member.total_meetings}</td>
                      <td>${member.attended}</td>
                      <td>${member.absent}</td>
                      <td>
                        <div class="attendance-rate">
                          <div class="rate-bar">
                            <div class="rate-fill" style="width: ${
                              member.attendance_rate
                            }%"></div>
                          </div>
                          <span class="rate-value">${
                            member.attendance_rate
                          }%</span>
                        </div>
                      </td>
                      <td>${member.total_hours} ساعة</td>
                      <td>${member.last_attendance || "لم يحضر"}</td>
                    </tr>
                  `,
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>

          <div class="report-actions">
            <button class="btn btn-primary" onclick="workspaceStatistics.exportAttendanceDetails()">
              <i class="fas fa-download"></i> تنزيل التقرير الكامل
            </button>
          </div>
        </div>
      `;
    }

    async fetchEngagementReport() {
      const response = await fetch(
        `/api/v1/workspaces/${this.workspaceId}/reports/engagement?period=${this.dateRange}`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        },
      );

      if (!response.ok) {
        throw new Error("Failed to fetch engagement report");
      }

      return await response.json();
    }

    renderEngagementReport(data) {
      const { trends, metrics, top_participants } = data;

      return `
        <div class="engagement-report">
          <div class="metrics-grid">
            <div class="metric-card">
              <div class="metric-icon" style="background: var(--color-bg-1)">
                <i class="fas fa-comment-alt"></i>
              </div>
              <div class="metric-info">
                <h3>${metrics.total_messages || 0}</h3>
                <p>رسائل الدردشة</p>
              </div>
            </div>
            <div class="metric-card">
              <div class="metric-icon" style="background: var(--color-bg-2)">
                <i class="fas fa-share-alt"></i>
              </div>
              <div class="metric-info">
                <h3>${metrics.screen_shares || 0}</h3>
                <p>مشاركات الشاشة</p>
              </div>
            </div>
            <div class="metric-card">
              <div class="metric-icon" style="background: var(--color-bg-3)">
                <i class="fas fa-microphone"></i>
              </div>
              <div class="metric-info">
                <h3>${metrics.voice_participation || 0}</h3>
                <p>مشاركات صوتية</p>
              </div>
            </div>
            <div class="metric-card">
              <div class="metric-icon" style="background: var(--color-bg-4)">
                <i class="fas fa-reply"></i>
              </div>
              <div class="metric-info">
                <h3>${metrics.reactions || 0}</h3>
                <p>ردود الفعل</p>
              </div>
            </div>
          </div>

          <div class="trends-section">
            <h4>منحنى نمو المشاركة</h4>
            <canvas id="engagement-trend-chart" height="250"></canvas>
          </div>

          <div class="top-participants">
            <h4>أكثر الأعضاء مشاركة</h4>
            <div class="participants-list">
              ${top_participants
                .map(
                  (participant, index) => `
                <div class="participant-item">
                  <div class="participant-rank">${index + 1}</div>
                  <div class="participant-avatar">
                    <img src="${
                      participant.avatar || "/assets/images/avatars/default.svg"
                    }" 
                         alt="${participant.name}">
                  </div>
                  <div class="participant-info">
                    <h5>${participant.name}</h5>
                    <p>${participant.role}</p>
                  </div>
                  <div class="participant-stats">
                    <div class="stat">
                      <span class="stat-value">${participant.messages}</span>
                      <span class="stat-label">رسائل</span>
                    </div>
                    <div class="stat">
                      <span class="stat-value">${participant.voice_time}h</span>
                      <span class="stat-label">صوت</span>
                    </div>
                    <div class="stat">
                      <span class="stat-value">${participant.score}</span>
                      <span class="stat-label">نقاط</span>
                    </div>
                  </div>
                </div>
              `,
                )
                .join("")}
            </div>
          </div>
        </div>
      `;
    }

    async fetchMembersReport() {
      const response = await fetch(
        `/api/v1/workspaces/${this.workspaceId}/reports/members?period=${this.dateRange}`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        },
      );

      if (!response.ok) {
        throw new Error("Failed to fetch members report");
      }

      return await response.json();
    }

    renderMembersReport(data) {
      const { members_activity, participation_analysis, inactive_members } =
        data;

      return `
        <div class="members-report">
          <div class="analysis-section">
            <h4>تحليل نشاط الأعضاء</h4>
            <div class="analysis-cards">
              <div class="analysis-card">
                <h5>نشط جداً</h5>
                <div class="analysis-count">${
                  participation_analysis.very_active || 0
                }</div>
                <div class="analysis-progress">
                  <div class="progress-bar" style="width: ${
                    (participation_analysis.very_active /
                      members_activity.length) *
                      100 || 0
                  }%"></div>
                </div>
              </div>
              <div class="analysis-card">
                <h5>نشط</h5>
                <div class="analysis-count">${
                  participation_analysis.active || 0
                }</div>
                <div class="analysis-progress">
                  <div class="progress-bar" style="width: ${
                    (participation_analysis.active / members_activity.length) *
                      100 || 0
                  }%"></div>
                </div>
              </div>
              <div class="analysis-card">
                <h5>قليل النشاط</h5>
                <div class="analysis-count">${
                  participation_analysis.low_active || 0
                }</div>
                <div class="analysis-progress">
                  <div class="progress-bar" style="width: ${
                    (participation_analysis.low_active /
                      members_activity.length) *
                      100 || 0
                  }%"></div>
                </div>
              </div>
              <div class="analysis-card">
                <h5>غير نشط</h5>
                <div class="analysis-count">${
                  participation_analysis.inactive || 0
                }</div>
                <div class="analysis-progress">
                  <div class="progress-bar" style="width: ${
                    (participation_analysis.inactive /
                      members_activity.length) *
                      100 || 0
                  }%"></div>
                </div>
              </div>
            </div>
          </div>

          <div class="activity-details">
            <h4>تفاصيل النشاط</h4>
            <div class="table-responsive">
              <table class="statistics-table">
                <thead>
                  <tr>
                    <th>العضو</th>
                    <th>الدور</th>
                    <th>آخر نشاط</th>
                    <th>إجمالي الاجتماعات</th>
                    <th>المشاركات الصوتية</th>
                    <th>رسائل الدردشة</th>
                    <th>مشاركات الشاشة</th>
                    <th>نقاط المشاركة</th>
                    <th>الحالة</th>
                  </tr>
                </thead>
                <tbody>
                  ${members_activity
                    .map(
                      (member) => `
                    <tr>
                      <td>
                        <div class="member-info">
                          <img src="${
                            member.avatar ||
                            "/assets/images/avatars/default.svg"
                          }" 
                               alt="${member.name}" class="member-avatar">
                          <div>
                            <strong>${member.name}</strong>
                            <small>${member.email}</small>
                          </div>
                        </div>
                      </td>
                      <td><span class="badge badge-${
                        member.role === "owner" ? "primary" : "secondary"
                      }">${member.role}</span></td>
                      <td>${member.last_active || "غير نشط"}</td>
                      <td>${member.meetings_attended}</td>
                      <td>${member.voice_participation}</td>
                      <td>${member.chat_messages}</td>
                      <td>${member.screen_shares}</td>
                      <td>
                        <div class="participation-score">
                          <div class="score-value">${
                            member.participation_score
                          }</div>
                          <div class="score-bar">
                            <div class="score-fill" style="width: ${
                              member.score_percentage
                            }%"></div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span class="status-badge status-${member.status}">
                          ${member.status === "active" ? "نشط" : "غير نشط"}
                        </span>
                      </td>
                    </tr>
                  `,
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>

          ${
            inactive_members.length > 0
              ? `
            <div class="inactive-members">
              <h4>الأعضاء الأقل نشاطاً (يتطلب متابعة)</h4>
              <div class="inactive-list">
                ${inactive_members
                  .map(
                    (member) => `
                  <div class="inactive-item">
                    <div class="inactive-avatar">
                      <img src="${
                        member.avatar || "/assets/images/avatars/default.svg"
                      }" 
                           alt="${member.name}">
                    </div>
                    <div class="inactive-info">
                      <h5>${member.name}</h5>
                      <p>آخر نشاط: ${member.last_activity}</p>
                      <p class="inactivity-reason">${
                        member.reason || "لم يتم تحديد السبب"
                      }</p>
                    </div>
                    <div class="inactive-actions">
                      <button class="btn btn-sm btn-primary" onclick="workspaceStatistics.sendReminder('${
                        member.id
                      }')">
                        <i class="fas fa-bell"></i> تذكير
                      </button>
                      <button class="btn btn-sm btn-secondary" onclick="workspaceStatistics.contactMember('${
                        member.id
                      }')">
                        <i class="fas fa-envelope"></i> تواصل
                      </button>
                    </div>
                  </div>
                `,
                  )
                  .join("")}
              </div>
            </div>
          `
              : ""
          }
        </div>
      `;
    }

    async fetchMeetingsReport() {
      const response = await fetch(
        `/api/v1/workspaces/${this.workspaceId}/reports/meetings?period=${this.dateRange}`,
        {
          headers: {
            Authorization: `Bearer ${this.getAccessToken()}`,
          },
        },
      );

      if (!response.ok) {
        throw new Error("Failed to fetch meetings report");
      }

      return await response.json();
    }

    renderMeetingsReport(data) {
      const { statistics, meetings_list, usage_analysis } = data;

      return `
        <div class="meetings-report">
          <div class="meeting-stats">
            <div class="stat-row">
              <div class="stat-item">
                <h4>${statistics.total_meetings || 0}</h4>
                <p>إجمالي الاجتماعات</p>
              </div>
              <div class="stat-item">
                <h4>${statistics.total_duration || 0}h</h4>
                <p>إجمالي المدة</p>
              </div>
              <div class="stat-item">
                <h4>${statistics.average_duration || 0}m</h4>
                <p>متوسط المدة</p>
              </div>
              <div class="stat-item">
                <h4>${statistics.average_participants || 0}</h4>
                <p>متوسط المشاركين</p>
              </div>
            </div>
          </div>

          <div class="usage-analysis">
            <h4>تحليل استخدام الوظائف</h4>
            <div class="usage-grid">
              <div class="usage-item">
                <h5>مشاركة الشاشة</h5>
                <div class="usage-bar">
                  <div class="usage-fill" style="width: ${
                    usage_analysis.screen_share_percentage || 0
                  }%"></div>
                </div>
                <div class="usage-value">${
                  usage_analysis.screen_share_percentage || 0
                }%</div>
              </div>
              <div class="usage-item">
                <h5>التسجيلات</h5>
                <div class="usage-bar">
                  <div class="usage-fill" style="width: ${
                    usage_analysis.recording_percentage || 0
                  }%"></div>
                </div>
                <div class="usage-value">${
                  usage_analysis.recording_percentage || 0
                }%</div>
              </div>
              <div class="usage-item">
                <h5>الذكاء الاصطناعي</h5>
                <div class="usage-bar">
                  <div class="usage-fill" style="width: ${
                    usage_analysis.ai_usage_percentage || 0
                  }%"></div>
                </div>
                <div class="usage-value">${
                  usage_analysis.ai_usage_percentage || 0
                }%</div>
              </div>
              <div class="usage-item">
                <h5>مشاركة الملفات</h5>
                <div class="usage-bar">
                  <div class="usage-fill" style="width: ${
                    usage_analysis.file_share_percentage || 0
                  }%"></div>
                </div>
                <div class="usage-value">${
                  usage_analysis.file_share_percentage || 0
                }%</div>
              </div>
            </div>
          </div>

          <div class="meetings-list">
            <h4>قائمة الاجتماعات</h4>
            <div class="table-responsive">
              <table class="statistics-table">
                <thead>
                  <tr>
                    <th>عنوان الاجتماع</th>
                    <th>التاريخ</th>
                    <th>المدة</th>
                    <th>المشاركون</th>
                    <th>المسجل</th>
                    <th>ملخص AI</th>
                    <th>الإجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  ${meetings_list
                    .map(
                      (meeting) => `
                    <tr>
                      <td>
                        <strong>${meeting.title}</strong>
                        ${
                          meeting.description
                            ? `<br><small>${meeting.description}</small>`
                            : ""
                        }
                      </td>
                      <td>${new Date(meeting.date).toLocaleDateString(
                        "ar-SA",
                      )}</td>
                      <td>${meeting.duration} دقيقة</td>
                      <td>${meeting.participants}</td>
                      <td>
                        ${
                          meeting.recorded
                            ? '<span class="badge badge-success"><i class="fas fa-check"></i> مسجل</span>'
                            : '<span class="badge badge-secondary">غير مسجل</span>'
                        }
                      </td>
                      <td>
                        ${
                          meeting.ai_summary
                            ? '<span class="badge badge-primary"><i class="fas fa-robot"></i> موجود</span>'
                            : '<span class="badge badge-secondary">غير موجود</span>'
                        }
                      </td>
                      <td>
                        <div class="action-buttons">
                          ${
                            meeting.recording_url
                              ? `
                            <button class="btn-icon" onclick="window.open('${meeting.recording_url}', '_blank')">
                              <i class="fas fa-play"></i>
                            </button>
                          `
                              : ""
                          }
                          ${
                            meeting.ai_summary_url
                              ? `
                            <button class="btn-icon" onclick="workspaceStatistics.viewSummary('${meeting.id}')">
                              <i class="fas fa-file-alt"></i>
                            </button>
                          `
                              : ""
                          }
                          <button class="btn-icon" onclick="workspaceStatistics.exportMeetingReport('${
                            meeting.id
                          }')">
                            <i class="fas fa-download"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  `,
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }

    initializeCharts(reportType, data) {
      switch (reportType) {
        case "attendance":
          this.createAttendanceChart(data);
          break;
        case "engagement":
          this.createEngagementChart(data);
          break;
        case "members":
          this.createMembersChart(data);
          break;
        case "meetings":
          this.createMeetingsChart(data);
          break;
      }
    }

    createAttendanceChart(data) {
      const ctx = document.getElementById("attendance-chart");
      if (!ctx) return;

      if (this.charts.attendance) {
        this.charts.attendance.destroy();
      }

      this.charts.attendance = new Chart(ctx, {
        type: "line",
        data: {
          labels: data.chart_data?.labels || [],
          datasets: [
            {
              label: "معدل الحضور %",
              data: data.chart_data?.values || [],
              borderColor: "#ea9836",
              backgroundColor: "rgba(234, 152, 54, 0.1)",
              tension: 0.4,
              fill: true,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            y: {
              beginAtZero: true,
              max: 100,
              ticks: {
                callback: function (value) {
                  return value + "%";
                },
              },
            },
          },
          plugins: {
            legend: {
              display: true,
              position: "top",
              labels: {
                font: {
                  family: "Tajawal, sans-serif",
                },
              },
            },
          },
        },
      });
    }

    createEngagementChart(data) {
      const ctx = document.getElementById("engagement-trend-chart");
      if (!ctx) return;

      if (this.charts.engagement) {
        this.charts.engagement.destroy();
      }

      const trendData = data.trends || [];
      this.charts.engagement = new Chart(ctx, {
        type: "line",
        data: {
          labels: trendData.map((t) => t.period),
          datasets: [
            {
              label: "رسائل الدردشة",
              data: trendData.map((t) => t.messages),
              borderColor: "#3b82f6",
              backgroundColor: "rgba(59, 130, 246, 0.1)",
              tension: 0.4,
            },
            {
              label: "المشاركات الصوتية",
              data: trendData.map((t) => t.voice),
              borderColor: "#10b981",
              backgroundColor: "rgba(16, 185, 129, 0.1)",
              tension: 0.4,
            },
            {
              label: "مشاركات الشاشة",
              data: trendData.map((t) => t.screen_shares),
              borderColor: "#8b5cf6",
              backgroundColor: "rgba(139, 92, 246, 0.1)",
              tension: 0.4,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            y: {
              beginAtZero: true,
            },
          },
          plugins: {
            legend: {
              display: true,
              position: "top",
            },
          },
        },
      });
    }

    async exportAttendanceDetails() {
      try {
        const response = await fetch(
          `/api/v1/workspaces/${this.workspaceId}/reports/export/attendance?period=${this.dateRange}`,
          {
            headers: { Authorization: `Bearer ${this.getAccessToken()}` },
          },
        );

        if (!response.ok) {
          this.showToast("فشل في تنزيل التقرير", "error");
          return;
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `attendance_report_${this.dateRange}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        this.showToast("تم تنزيل تقرير الحضور", "success");
      } catch (err) {
        this.showToast("فشل في تنزيل التقرير", "error");
      }
    }

    async exportMeetingReport(meetingId) {
      try {
        const response = await fetch(
          `/api/v1/workspaces/${
            this.workspaceId
          }/reports/export/meetings?meetingId=${encodeURIComponent(meetingId)}`,
          {
            headers: { Authorization: `Bearer ${this.getAccessToken()}` },
          },
        );

        if (!response.ok) {
          this.showToast("فشل في تنزيل تقرير الاجتماع", "error");
          return;
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `meeting_${meetingId}_report.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        this.showToast("تم تنزيل تقرير الاجتماع", "success");
      } catch (err) {
        this.showToast("فشل في تنزيل تقرير الاجتماع", "error");
      }
    }

    async viewSummary(meetingId) {
      // Try to open AI summary if available via endpoint
      try {
        // Try legacy summary endpoint first; if not found, fallback to fetching meeting details
        const summaryUrl = `/api/v1/workspaces/${this.workspaceId}/meetings/${meetingId}/summary`;
        let response = await fetch(summaryUrl, {
          headers: { Authorization: `Bearer ${this.getAccessToken()}` },
        });

        let summaryText = null;
        if (response.ok) {
          const data = await response.json();
          summaryText = data.summary || data.ai_summary || null;
        }

        if (!summaryText) {
          // Fallback: fetch meeting list from the new meetings endpoint and find the meeting
          const listUrl = `/api/v1/meetings/workspace/${this.workspaceId}`;
          response = await fetch(listUrl, {
            headers: { Authorization: `Bearer ${this.getAccessToken()}` },
          });

          if (!response.ok) {
            this.showToast("لا يوجد ملخص متاح للاجتماع", "error");
            return;
          }

          const data = await response.json();
          const meetings = [...(data.upcoming || []), ...(data.past || [])];
          const meeting = meetings.find(
            (m) =>
              m.event_id === meetingId ||
              m.meeting_id === meetingId ||
              m.room_id === meetingId,
          );

          if (meeting) {
            summaryText =
              meeting.summary || meeting.description || "No summary available";
          } else {
            this.showToast("لا يوجد ملخص متاح للاجتماع", "error");
            return;
          }
        }

        const modal = document.createElement("div");
        modal.className = "modal-overlay";
        modal.innerHTML = `
          <div class="modal-content">
            <div class="modal-header">
              <h3>ملخص الاجتماع</h3>
              <button class="modal-close"><i class="fas fa-times"></i></button>
            </div>
            <div class="modal-body"><pre style="white-space:pre-wrap">${summaryText}</pre></div>
            <div class="modal-footer">
              <button class="btn btn-secondary modal-close">إغلاق</button>
            </div>
          </div>
        `;

        document.body.appendChild(modal);
        modal
          .querySelectorAll(".modal-close")
          .forEach((btn) =>
            btn.addEventListener("click", () => modal.remove()),
          );
      } catch (err) {
        this.showToast("فشل في استرجاع ملخص الاجتماع", "error");
      }
    }

    sendReminder(userId) {
      // Open mail client to send a reminder to the member (best-effort)
      // Try to resolve email via DOM members list if present
      const memberRow = document.querySelector(`[data-user-id="${userId}"]`);
      const email = memberRow
        ?.querySelector(".member-email")
        ?.textContent?.trim();
      if (email) {
        const subject = encodeURIComponent("تذكير: نشاط الحضور والمشاركة");
        const body = encodeURIComponent(
          "مرحباً،\n\nلاحظنا انخفاض في نشاطك داخل المساحة التعليمية، نرجو الاطلاع والمشاركة.",
        );
        window.location.href = `mailto:${email}?subject=${subject}&body=${body}`;
        this.showToast("تم فتح تطبيق البريد لإرسال التذكير", "success");
      } else {
        this.showToast("البريد الإلكتروني غير متوفر لإرسال التذكير", "error");
      }
    }

    contactMember(userId) {
      // Open a new message compose via mailto if email available
      const memberRow = document.querySelector(`[data-user-id="${userId}"]`);
      const email = memberRow
        ?.querySelector(".member-email")
        ?.textContent?.trim();
      if (email) {
        window.location.href = `mailto:${email}`;
      } else {
        this.showToast("البريد الإلكتروني غير متوفر", "error");
      }
    }

    createMembersChart(data) {
      // simple bar showing participation_score for top members
      const container = document.getElementById("members-chart");
      if (!container || !window.Chart) return;
      const ctx = document.createElement("canvas");
      container.appendChild(ctx);
      const members = data.members_activity || [];
      const labels = members.slice(0, 10).map((m) => m.name || m.user_id);
      const values = members
        .slice(0, 10)
        .map((m) => m.participation_score || 0);
      new Chart(ctx, {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: "نقاط المشاركة",
              data: values,
              backgroundColor: "#3b82f6",
            },
          ],
        },
        options: { responsive: true, maintainAspectRatio: false },
      });
    }

    createMeetingsChart(data) {
      const container = document.getElementById("meetings-chart");
      if (!container || !window.Chart) return;
      const ctx = document.createElement("canvas");
      container.appendChild(ctx);
      const meetings = data.meetings_list || [];
      const labels = meetings.map((m) =>
        new Date(m.date).toLocaleDateString("ar-SA"),
      );
      const values = meetings.map((m) => m.participants || 0);
      new Chart(ctx, {
        type: "line",
        data: {
          labels,
          datasets: [
            {
              label: "المشاركون",
              data: values,
              borderColor: "#ea9836",
              backgroundColor: "rgba(234,152,54,0.1)",
              fill: true,
            },
          ],
        },
        options: { responsive: true, maintainAspectRatio: false },
      });
    }

    async exportReport(format) {
      try {
        const response = await fetch(
          `/api/v1/workspaces/${this.workspaceId}/reports/export/${this.currentReport}?format=${format}&period=${this.dateRange}`,
          {
            headers: {
              Authorization: `Bearer ${this.getAccessToken()}`,
            },
          },
        );

        if (response.ok) {
          const blob = await response.blob();
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `report_${this.currentReport}_${this.dateRange}.${format}`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);

          this.showToast(`تم تصدير التقرير بنجاح`, "success");
        } else {
          throw new Error("Failed to export report");
        }
      } catch (error) {
        console.error("Error exporting report:", error);
        this.showToast("فشل في تصدير التقرير", "error");
      }
    }

    openScheduleModal() {
      // إنشاء نافذة جدولة التقارير
      const modalHTML = `
        <div class="modal-overlay" id="scheduleReportModal">
          <div class="modal-content">
            <div class="modal-header">
              <h3>جدولة تقرير دوري</h3>
              <button class="modal-close" onclick="this.closest('.modal-overlay').remove()">
                <i class="fas fa-times"></i>
              </button>
            </div>
            <div class="modal-body">
              <form id="scheduleReportForm">
                <div class="form-group">
                  <label>نوع التقرير</label>
                  <select name="report_type" class="form-control" required>
                    <option value="attendance">تقرير الحضور</option>
                    <option value="engagement">تقرير المشاركة</option>
                    <option value="members">تقرير نشاط الأعضاء</option>
                    <option value="meetings">تقرير الاجتماعات</option>
                  </select>
                </div>
                
                <div class="form-group">
                  <label>التكرار</label>
                  <select name="frequency" class="form-control" required>
                    <option value="daily">يومي</option>
                    <option value="weekly" selected>أسبوعي</option>
                    <option value="monthly">شهري</option>
                  </select>
                </div>
                
                <div class="form-group">
                  <label>يوم الإرسال</label>
                  <select name="send_day" class="form-control">
                    <option value="monday">الاثنين</option>
                    <option value="tuesday">الثلاثاء</option>
                    <option value="wednesday">الأربعاء</option>
                    <option value="thursday">الخميس</option>
                    <option value="friday">الجمعة</option>
                    <option value="saturday">السبت</option>
                    <option value="sunday">الأحد</option>
                  </select>
                </div>
                
                <div class="form-group">
                  <label>توقيت الإرسال</label>
                  <input type="time" name="send_time" class="form-control" value="09:00" required>
                </div>
                
                <div class="form-group">
                  <label>البريد الإلكتروني</label>
                  <input type="email" name="email" class="form-control" 
                         placeholder="ادخل البريد الإلكتروني" required>
                </div>
                
                <div class="form-group">
                  <label>تنسيق التقرير</label>
                  <div class="format-options">
                    <label class="radio-label">
                      <input type="radio" name="format" value="pdf" checked>
                      <span>PDF</span>
                    </label>
                    <label class="radio-label">
                      <input type="radio" name="format" value="excel">
                      <span>Excel</span>
                    </label>
                    <label class="radio-label">
                      <input type="radio" name="format" value="both">
                      <span>كلا التنسيقين</span>
                    </label>
                  </div>
                </div>
              </form>
            </div>
            <div class="modal-footer">
              <button class="btn btn-secondary" onclick="this.closest('.modal-overlay').remove()">إلغاء</button>
              <button class="btn btn-primary" onclick="workspaceStatistics.submitScheduleForm()">جدولة</button>
            </div>
          </div>
        </div>
      `;

      document.body.insertAdjacentHTML("beforeend", modalHTML);
    }

    async submitScheduleForm() {
      try {
        const form = document.getElementById("scheduleReportForm");
        const formData = new FormData(form);

        const response = await fetch(
          `/api/v1/workspaces/${this.workspaceId}/reports/schedule`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${this.getAccessToken()}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(Object.fromEntries(formData)),
          },
        );

        if (response.ok) {
          const result = await response.json();
          this.showToast("تم جدولة التقرير بنجاح", "success");
          document.getElementById("scheduleReportModal")?.remove();
        } else {
          throw new Error("Failed to schedule report");
        }
      } catch (error) {
        console.error("Error scheduling report:", error);
        this.showToast("فشل في جدولة التقرير", "error");
      }
    }

    showToast(message, type = "info") {
      // تنفيذ بسيط للإشعارات
      const toast = document.createElement("div");
      toast.className = `toast toast-${type}`;
      toast.textContent = message;
      toast.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 12px 24px;
        background: ${
          type === "success"
            ? "#10b981"
            : type === "error"
              ? "#ef4444"
              : "#3b82f6"
        };
        color: white;
        border-radius: 8px;
        z-index: 10000;
      `;

      document.body.appendChild(toast);

      setTimeout(() => {
        toast.remove();
      }, 3000);
    }

    showError(message) {
      const container = document.getElementById("statistics-content");
      if (container) {
        container.innerHTML = `
          <div class="report-error">
            <i class="fas fa-exclamation-triangle"></i>
            <h4>فشل في تحميل التقرير</h4>
            <p>${message}</p>
            <button class="btn btn-primary" onclick="workspaceStatistics.init()">
              إعادة المحاولة
            </button>
          </div>
        `;
      }
    }

    getAccessToken() {
      return localStorage.getItem("access_token") || "";
    }
  }

  window.WorkspaceStatistics = WorkspaceStatistics;
}

export default WorkspaceStatistics;
