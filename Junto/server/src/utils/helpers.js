// server/src/utils/helpers.js

import {
  UserProfileRepository,
  UserSettingsRepository,
  UserDevicesRepository,
} from "../infra/drizzle/repositories/index.js";

/**
 * دالة لحساب الأحرف الأولى من الاسم الكامل أو البريد الإلكتروني.
 */
export function getInitials(name) {
  if (!name) return "";
  return name
    .split(" ")
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase()
    .substring(0, 2);
}

/**
 * دالة لإنشاء رابط embed
 */
export function getEmbedUrl(url, type) {
  if (!url || url === "#") return null;

  if (url.includes("docs.google.com")) {
    if (url.includes("/document/d/")) {
      return url.replace(/\/edit.*$/, "/preview");
    } else if (url.includes("/spreadsheets/d/")) {
      return url.replace(/\/edit.*$/, "/view?rm=minimal");
    } else if (url.includes("/presentation/d/")) {
      return url.replace(/\/edit.*$/, "/embed");
    }
  }
  return url;
}

/**
 * دالة للتحقق من صحة UUID
 */
export function isValidUUID(uuid) {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
}

/**
 * تحويل camelCase إلى snake_case
 */
export function toSnakeCase(str) {
  if (!str) return str;
  return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/**
 * Generate QR Code URL using external API
 */
export function generateQRCode(url) {
  try {
    return `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(
      url
    )}`;
  } catch (e) {
    console.log("Using external QR service:", e.message);
    return `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(
      url
    )}`;
  }
}

/**
 * دالة لتحديد نوع الملف
 */
export function getFileType(mimeType) {
  const types = {
    "application/pdf": "pdf",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      "docx",
    "application/vnd.ms-excel": "xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/vnd.ms-powerpoint": "ppt",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation":
      "pptx",
    "image/": "image",
    "video/": "video",
    "audio/": "audio",
    "text/": "text",
  };

  for (const [key, value] of Object.entries(types)) {
    if (mimeType.startsWith(key)) {
      return value;
    }
  }

  return "other";
}

/**
 * دالة لتحديد MIME type من امتداد الملف
 */
export function getMimeType(filename) {
  const ext = filename.split(".").pop().toLowerCase();
  const mimeTypes = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    gif: "image/gif",
    bmp: "image/bmp",
    webp: "image/webp",
    svg: "image/svg+xml",
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    txt: "text/plain",
    rtf: "application/rtf",
    csv: "text/csv",
    mp4: "video/mp4",
    avi: "video/x-msvideo",
    mov: "video/quicktime",
    wmv: "video/x-ms-wmv",
    flv: "video/x-flv",
    webm: "video/webm",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    ogg: "audio/ogg",
    m4a: "audio/mp4",
    zip: "application/zip",
    rar: "application/x-rar-compressed",
    "7z": "application/x-7z-compressed",
    tar: "application/x-tar",
    gz: "application/gzip",
  };

  return mimeTypes[ext] || "application/octet-stream";
}

// Get Document Type
export function getDocumentType(mimeType) {
  const types = {
    "application/pdf": "pdf",
    "application/msword": "word_online",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      "word_online",
    "application/vnd.ms-excel": "excel_online",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
      "excel_online",
    "application/vnd.ms-powerpoint": "powerpoint_online",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation":
      "powerpoint_online",
    "image/jpeg": "other",
    "image/png": "other",
    "image/gif": "other",
    "text/plain": "other",
    "video/mp4": "other",
    "audio/mpeg": "other",
  };

  for (const [key, value] of Object.entries(types)) {
    if (mimeType.includes(key)) {
      return value;
    }
  }
  return "other";
}

// Cloud-specific document type helpers used across controllers
export function getGoogleDriveDocumentType(mimeType) {
  const types = {
    "application/vnd.google-apps.document": "google-docs",
    "application/vnd.google-apps.spreadsheet": "google-sheets",
    "application/vnd.google-apps.presentation": "google-slides",
    "application/vnd.google-apps.folder": "folder",
    "application/pdf": "pdf",
  };

  return types[mimeType] || "other";
}

export function getOneDriveDocumentType(mimeType) {
  const types = {
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      "word",
    "application/msword": "word",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
      "excel",
    "application/vnd.ms-excel": "excel",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation":
      "powerpoint",
    "application/vnd.ms-powerpoint": "powerpoint",
    "application/pdf": "pdf",
  };

  return types[mimeType] || "other";
}

// Validate email
export function isValidEmail(email) {
  if (!email) return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

// Map mime or filename to high-level category used across the app
export function mimeToCategory(mime, name) {
  if (!mime && name) {
    const ext = name.split(".").pop().toLowerCase();
    if (["doc", "docx"].includes(ext)) return "word";
    if (["xls", "xlsx"].includes(ext)) return "excel";
    if (["ppt", "pptx"].includes(ext)) return "powerpoint";
    if (ext === "pdf") return "pdf";
  }

  const ALLOWED_MIME = {
    word: [
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    excel: [
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ],
    powerpoint: [
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ],
    pdf: ["application/pdf"],
  };

  for (const [cat, mimes] of Object.entries(ALLOWED_MIME)) {
    if (mimes.includes(mime)) return cat;
  }
  return "other";
}

// Reporting and date helpers (moved from workspace controllers)
export function calculateStartDate(period) {
  const now = new Date();
  switch (period) {
    case "7days":
      return new Date(now.setDate(now.getDate() - 7));
    case "90days":
      return new Date(now.setDate(now.getDate() - 90));
    case "custom":
      return new Date(now.setDate(now.getDate() - 30));
    default:
      return new Date(now.setDate(now.getDate() - 30));
  }
}

export function calculateNextRun(frequency) {
  const now = new Date();
  switch (frequency) {
    case "daily":
      return new Date(now.setDate(now.getDate() + 1));
    case "weekly":
      return new Date(now.setDate(now.getDate() + 7));
    case "monthly":
      return new Date(now.setMonth(now.getMonth() + 1));
    default:
      return new Date(now.setDate(now.getDate() + 7));
  }
}

export function getWeekStart(date) {
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(date.setDate(diff));
}

export function formatWeek(date) {
  return `الأسبوع ${date.getDate()}/${date.getMonth() + 1}`;
}

export function formatDate(date) {
  return new Date(date).toLocaleDateString("ar-SA", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function calculateUsagePercentage(usageData, activityType) {
  if (!usageData || usageData.length === 0) return 0;

  const activityCount =
    usageData.find((item) => item.activity_type === activityType)?.count || 0;
  const totalActivities = usageData.reduce((sum, item) => sum + item.count, 0);

  return totalActivities > 0
    ? Math.round((activityCount / totalActivities) * 100)
    : 0;
}

export function calculateTotalDuration(meetings) {
  return meetings.reduce((total, meeting) => {
    if (meeting.scheduled_start_time && meeting.scheduled_end_time) {
      const start = new Date(meeting.scheduled_start_time);
      const end = new Date(meeting.scheduled_end_time);
      return total + (end - start) / (1000 * 60 * 60);
    }
    return total;
  }, 0);
}

export function calculateAverageDuration(meetings) {
  if (meetings.length === 0) return 0;
  const totalMinutes = meetings.reduce((total, meeting) => {
    if (meeting.scheduled_start_time && meeting.scheduled_end_time) {
      const start = new Date(meeting.scheduled_start_time);
      const end = new Date(meeting.scheduled_end_time);
      return total + (end - start) / (1000 * 60);
    }
    return total;
  }, 0);
  return Math.round(totalMinutes / meetings.length);
}

export function calculateAverageParticipants(meetings) {
  if (meetings.length === 0) return 0;
  const totalParticipants = meetings.reduce((total, meeting) => {
    return total + (meeting.room_attendees?.[0]?.count || 0);
  }, 0);
  return Math.round(totalParticipants / meetings.length);
}

export function calculateMeetingDuration(meeting) {
  if (meeting.scheduled_start_time && meeting.scheduled_end_time) {
    const start = new Date(meeting.scheduled_start_time);
    const end = new Date(meeting.scheduled_end_time);
    return Math.round((end - start) / (1000 * 60));
  }
  return 0;
}

export function processMeetingsData(meetings, usageData) {
  const statistics = {
    total_meetings: meetings.length,
    total_duration: calculateTotalDuration(meetings),
    average_duration: calculateAverageDuration(meetings),
    average_participants: calculateAverageParticipants(meetings),
  };

  const meetingsList = meetings.map((meeting) => ({
    id: meeting.room_id,
    title: meeting.title,
    date: meeting.scheduled_start_time,
    duration: calculateMeetingDuration(meeting),
    participants: meeting.room_attendees?.[0]?.count || 0,
    recorded: !!meeting.recording_url,
    ai_summary: meeting.has_summary,
    description: meeting.description,
    recording_url: meeting.recording_url,
    ai_summary_url: meeting.ai_summary_url,
  }));

  const usageAnalysis = {
    screen_share_percentage: calculateUsagePercentage(
      usageData,
      "screen_share"
    ),
    recording_percentage: calculateUsagePercentage(usageData, "recording"),
    ai_usage_percentage: calculateUsagePercentage(usageData, "ai_summary"),
    file_share_percentage: calculateUsagePercentage(usageData, "file_share"),
  };

  return {
    statistics,
    meetingsList,
    usageAnalysis,
  };
}

// Additional reporting helpers
export function processAttendanceData(meetings, members) {
  const attendanceMap = new Map();

  // تهيئة خريطة الحضور لكل عضو
  members.forEach((member) => {
    attendanceMap.set(member.user_id, {
      member_id: member.user_id,
      name: member.user_profile?.full_name || "مستخدم غير معروف",
      avatar: member.user_profile?.avatar_url,
      email: member.user_profile?.email,
      role: member.role,
      total_meetings: 0,
      attended: 0,
      absent: 0,
      attendance_rate: 0,
      total_hours: 0,
      last_attendance: null,
    });
  });

  // معالجة كل اجتماع
  meetings.forEach((meeting) => {
    const meetingDate = new Date(meeting.scheduled_start_time);
    const attendees = meeting.room_attendees || [];

    attendees.forEach((attendee) => {
      const memberData = attendanceMap.get(attendee.user_id);
      if (memberData) {
        memberData.attended++;
        memberData.total_meetings++;

        // حساب ساعات الحضور
        if (attendee.joined_at && attendee.left_at) {
          const joined = new Date(attendee.joined_at);
          const left = new Date(attendee.left_at);
          const hours = (left - joined) / (1000 * 60 * 60);
          memberData.total_hours += hours;
        }

        // تحديث آخر حضور
        if (
          !memberData.last_attendance ||
          new Date(attendee.joined_at) > new Date(memberData.last_attendance)
        ) {
          memberData.last_attendance = attendee.joined_at;
        }
      }
    });
  });

  // حساب الغياب ومعدل الحضور
  attendanceMap.forEach((memberData) => {
    memberData.absent = meetings.length - memberData.attended;
    memberData.attendance_rate =
      meetings.length > 0
        ? Math.round((memberData.attended / meetings.length) * 100)
        : 0;
  });

  return {
    members: Array.from(attendanceMap.values()),
    meetings: meetings.map((meeting) => ({
      id: meeting.room_id,
      title: meeting.title,
      date: meeting.scheduled_start_time,
      attendees_count: meeting.room_attendees?.length || 0,
    })),
  };
}

export function calculateAttendanceStatistics(attendanceData) {
  const members = attendanceData.members;
  const meetings = attendanceData.meetings;

  if (members.length === 0 || meetings.length === 0) {
    return {
      total_meetings: 0,
      average_attendance: 0,
      total_hours: 0,
      most_active_member: "-",
    };
  }

  // حساب متوسط الحضور
  const totalAttendanceRate = members.reduce(
    (sum, member) => sum + member.attendance_rate,
    0
  );
  const averageAttendance = Math.round(totalAttendanceRate / members.length);

  // حساب إجمالي الساعات
  const totalHours = members.reduce(
    (sum, member) => sum + member.total_hours,
    0
  );

  // العضو الأكثر حضوراً
  const mostActiveMember = members.reduce((prev, current) =>
    prev.attended > current.attended ? prev : current
  );

  return {
    total_meetings: meetings.length,
    average_attendance: averageAttendance,
    total_hours: Math.round(totalHours * 100) / 100,
    most_active_member: mostActiveMember.name,
  };
}

export function processEngagementData(activityLogs, messages, members) {
  // حساب المقاييس الإجمالية
  const metrics = {
    total_messages: messages?.length || 0,
    screen_shares: activityLogs.filter(
      (log) => log.activity_type === "screen_share"
    ).length,
    voice_participation: activityLogs.filter(
      (log) => log.activity_type === "voice_participation"
    ).length,
    reactions: activityLogs.filter((log) => log.activity_type === "reaction")
      .length,
  };

  // حساب الاتجاهات (مجموعة حسب الأسبوع)
  const trends = calculateWeeklyTrends(activityLogs, messages);

  // تحديد أكثر المشاركين نشاطاً
  const topParticipants = calculateTopParticipants(members);

  return {
    metrics,
    trends,
    topParticipants,
  };
}

export function calculateWeeklyTrends(activityLogs, messages) {
  const weeklyData = {};

  // تجميع البيانات أسبوعياً
  [...activityLogs, ...(messages || [])].forEach((item) => {
    const date = new Date(item.created_at);
    const weekStart = getWeekStart(date);
    const weekKey = weekStart.toISOString().split("T")[0];

    if (!weeklyData[weekKey]) {
      weeklyData[weekKey] = {
        period: formatWeek(weekStart),
        messages: 0,
        voice: 0,
        screen_shares: 0,
        reactions: 0,
      };
    }

    if (item.message_text) {
      weeklyData[weekKey].messages++;
    } else if (item.activity_type === "voice_participation") {
      weeklyData[weekKey].voice++;
    } else if (item.activity_type === "screen_share") {
      weeklyData[weekKey].screen_shares++;
    } else if (item.activity_type === "reaction") {
      weeklyData[weekKey].reactions++;
    }
  });

  return Object.values(weeklyData).sort((a, b) =>
    a.period.localeCompare(b.period)
  );
}

export function calculateTopParticipants(members) {
  return members
    .map((member) => ({
      id: member.user_id,
      name: member.user_profile?.full_name || "مستخدم غير معروف",
      avatar: member.user_profile?.avatar_url,
      role: member.role,
      messages: member.chat_participation_count || 0,
      voice_time:
        Math.round(((member.total_meeting_time_seconds || 0) / 3600) * 100) /
        100,
      screen_shares: member.screen_share_count || 0,
      score: member.participation_score || 0,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
}

export function determineMemberStatus(lastActivity, startDate) {
  if (!lastActivity) return "inactive";

  const lastActiveDate = new Date(lastActivity);
  const cutoffDate = new Date(startDate);

  if (lastActiveDate < cutoffDate) {
    return "inactive";
  }

  const daysSinceLastActive =
    (new Date() - lastActiveDate) / (1000 * 60 * 60 * 24);

  if (daysSinceLastActive <= 7) {
    return "active";
  } else if (daysSinceLastActive <= 30) {
    return "low_active";
  } else {
    return "inactive";
  }
}

export function analyzeParticipationLevels(membersActivity) {
  const scores = membersActivity.map((m) => m.participation_score || 0);
  const maxScore = Math.max(...scores);

  return {
    very_active: membersActivity.filter(
      (m) => (m.participation_score || 0) > maxScore * 0.7
    ).length,
    active: membersActivity.filter((m) => {
      const score = m.participation_score || 0;
      return score > maxScore * 0.3 && score <= maxScore * 0.7;
    }).length,
    low_active: membersActivity.filter((m) => {
      const score = m.participation_score || 0;
      return score > 0 && score <= maxScore * 0.3;
    }).length,
    inactive: membersActivity.filter((m) => (m.participation_score || 0) === 0)
      .length,
  };
}

export function processMembersData(members, recentActivity, startDate) {
  const membersActivity = members.map((member) => {
    const memberActivities = recentActivity.filter(
      (activity) => activity.user_id === member.user_id
    );
    const lastActivity =
      memberActivities.length > 0
        ? new Date(
            Math.max(...memberActivities.map((a) => new Date(a.created_at)))
          )
        : null;

    return {
      id: member.user_id,
      name: member.user_profile?.full_name || "مستخدم غير معروف",
      avatar: member.user_profile?.avatar_url,
      email: member.user_profile?.email,
      role: member.role,
      last_active: lastActivity ? formatDate(lastActivity) : "غير نشط",
      meetings_attended: member.meetings_attended || 0,
      voice_participation: member.voice_participation_count || 0,
      chat_messages: member.chat_participation_count || 0,
      screen_shares: member.screen_share_count || 0,
      participation_score: member.participation_score || 0,
      score_percentage: Math.min(member.participation_score || 0, 100),
      status: determineMemberStatus(lastActivity, startDate),
    };
  });

  const participationAnalysis = analyzeParticipationLevels(membersActivity);
  const inactiveMembers = membersActivity.filter(
    (member) => member.status === "inactive"
  );

  return {
    membersActivity,
    participationAnalysis,
    inactiveMembers,
  };
}

// ----------------- AI / NLP Helpers -----------------
export function detectPriority(text) {
  if (!text) return "low";
  if (/عاجل|مهم|فوري/.test(text)) return "high";
  if (/قريب|خلال/.test(text)) return "medium";
  return "low";
}

export function extractDueDate(text) {
  // very lightweight due date parser (placeholder)
  if (!text) return null;
  const m = text.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    const day = parseInt(m[1], 10);
    const month = parseInt(m[2], 10) - 1;
    const year = parseInt(m[3], 10);
    return new Date(year, month, day);
  }
  // fallback: 7 days from now
  return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
}

export function extractActionItemsFromText(text, options = {}) {
  const taskPatterns = [
    { pattern: /سأقوم بـ(.+?)(?:بحلول|قبل|في)(.+?)(?:\.|$)/i, group: 1 },
    { pattern: /يجب أن (.+?)(?:بحلول|قبل|في)(.+?)(?:\.|$)/i, group: 1 },
    {
      pattern: /(مهمة|تسليم):(.+?)(?:موعد نهائي|بحلول)(.+?)(?:\.|$)/i,
      group: 2,
    },
    { pattern: /I will (.+?)(?:\.|$)/i, group: 1 },
    { pattern: /I'll work on (.+?)(?:\.|$)/i, group: 1 },
  ];

  const items = [];
  for (const { pattern, group } of taskPatterns) {
    const matches = text.matchAll(new RegExp(pattern, "gi"));
    for (const match of matches) {
      items.push({
        task_text: (match[group] || text).trim(),
        due_date: extractDueDate(match[2] || ""),
        priority: detectPriority(text),
        status: "pending",
      });
    }
  }

  // Also look for lines that contain keywords like 'action' or 'task'
  const lines = text.split(/[\n\.]/g);
  for (const l of lines) {
    const lower = l.toLowerCase();
    if (
      lower.includes("action") ||
      lower.includes("task") ||
      lower.includes("مهام") ||
      lower.includes("مهمة")
    ) {
      items.push({
        task_text: l.trim(),
        due_date: null,
        priority: detectPriority(l),
        status: "pending",
      });
    }
  }

  return items;
}

export function analyzeTextForTranscript(text, tokenizer) {
  const highlights = [];
  const entities = { people: [], dates: [], topics: [] };

  // simple keyword highlights
  const keywords = ["هام", "مهم", "رجاء", "ملاحظة", "سؤال", "ضروري", "مطلوب"];
  for (const kw of keywords) {
    if (text.includes(kw)) {
      highlights.push({
        keyword: kw,
        context: text.substring(
          Math.max(0, text.indexOf(kw) - 50),
          Math.min(text.length, text.indexOf(kw) + 50)
        ),
      });
    }
  }

  // simple person name extraction (Arabic/English)
  const arabicNamePattern = /[آأإا-ي]{3,}\s+[آأإا-ي]{3,}/g;
  const englishNamePattern = /[A-Z][a-z]+\s+[A-Z][a-z]+/g;
  entities.people = [
    ...(text.match(arabicNamePattern) || []),
    ...(text.match(englishNamePattern) || []),
  ];

  // dates
  const datePatterns = [
    /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/g,
    /\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2}/g,
    /(يناير|فبراير|مارس|أبريل|مايو|يونيو|يوليو|أغسطس|سبتمبر|أكتوبر|نوفمبر|ديسمبر)\s+\d{1,2}/g,
  ];
  for (const p of datePatterns) {
    entities.dates.push(...(text.match(p) || []));
  }

  // topics: naive keyword extraction
  const words = tokenizer ? tokenizer.tokenize(text) : text.split(/\s+/);
  const stopWords = [
    "و",
    "في",
    "على",
    "من",
    "إلى",
    "أن",
    "هذا",
    "هذه",
    "the",
    "and",
    "that",
    "for",
  ];

  entities.topics = words
    .filter((w) => w.length > 2 && !stopWords.includes(w))
    .slice(0, 10);

  // sentiment analysis (basic)
  const positiveWords = ["جيد", "ممتاز", "رائع", "شكراً", "ناجح"];
  const negativeWords = ["سيء", "مشكلة", "خطأ", "فشل", "معتذر"];

  let score = 0;
  for (const w of words) {
    if (positiveWords.includes(w)) score++;
    if (negativeWords.includes(w)) score--;
  }

  const finalSentiment =
    score > 1 ? "positive" : score < -1 ? "negative" : "neutral";

  return { highlights, entities, sentiment: finalSentiment };
}

/**
 * Normalize workspace update data from client to DB format
 */
export const normalizeWorkspaceUpdateData = (updateData) => {
  const normalized = { ...updateData };

  if (typeof normalized.privacy_setting !== "undefined") {
    normalized.access_mode = normalized.privacy_setting;
    delete normalized.privacy_setting;
  }

  if (typeof normalized.calendar_integration !== "undefined") {
    normalized.calendar_integrated = normalized.calendar_integration;
    delete normalized.calendar_integration;
  }

  // Add updated_at timestamp
  normalized.updated_at = new Date();

  return normalized;
};

/**
 * Process member emails from different input formats
 */
export const processMemberEmails = (members) => {
  let memberEmails = [];

  if (typeof members === "string") {
    memberEmails = members
      .split(",")
      .map((email) => email.trim())
      .filter((email) => email);
  } else if (Array.isArray(members)) {
    memberEmails = members
      .map((member) =>
        typeof member === "string" ? member.trim() : member.email?.trim()
      )
      .filter((email) => email);
  }

  return memberEmails;
};

/**
 * Format workspace members response
 */
export const formatWorkspaceMembers = (members) => {
  return members.map((member) => ({
    ...member,
    user: {
      id: member.user_id,
      email: member.users?.email || "",
      user_metadata: member.users?.raw_user_meta_data || {},
    },
  }));
};

/**
 * Generate random access code
 */
export const generateAccessCode = () => {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
};

/**
 * Check if user has admin privileges
 */
export const hasAdminPrivileges = (member) => {
  return member && (member.role === "owner" || member.role === "admin");
};

// إضافة دوال جديدة للمساعدة في chatbots
export function truncateText(text, maxLength) {
  if (!text) return "";
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + "...";
}

export function detectLanguageFromText(text) {
  if (!text) return "ar";

  // تحقق من وجود أحرف عربية
  const arabicRegex = /[\u0600-\u06FF]/;
  const englishRegex = /^[a-zA-Z\s]+$/;

  if (arabicRegex.test(text)) return "ar";
  if (englishRegex.test(text)) return "en";

  // إذا كان النص فارغاً أو مختلطاً، نعود للغة العربية كافتراضي
  return "ar";
}

export function sanitizeChatbotInput(input) {
  if (!input) return "";

  // إزالة علامات HTML والتحكم الأساسي في XSS
  return input
    .replace(/<[^>]*>/g, "") // إزالة علامات HTML
    .replace(/javascript:/gi, "") // إزالة javascript: links
    .replace(/on\w+="[^"]*"/gi, "") // إزالة event handlers
    .trim();
}

export function validateChatbotMessage(message) {
  if (!message || typeof message !== "string") {
    return { valid: false, error: "الرسالة مطلوبة ويجب أن تكون نصاً" };
  }

  const trimmed = message.trim();
  if (trimmed.length === 0) {
    return { valid: false, error: "الرسالة لا يمكن أن تكون فارغة" };
  }

  if (trimmed.length > 5000) {
    return { valid: false, error: "الرسالة طويلة جداً (الحد الأقصى 5000 حرف)" };
  }

  return { valid: true, message: trimmed };
}

// دالة لتحويل بيانات chatbot_conversations لـ API response
export function formatChatbotConversation(conversation) {
  if (!conversation) return null;

  return {
    id: conversation.id,
    user_id: conversation.user_id,
    user_message: conversation.user_message,
    bot_response: conversation.bot_response,
    source: conversation.source,
    topic: conversation.topic,
    created_at: conversation.created_at,
    updated_at: conversation.updated_at,
  };
}

// دالة لتحويل مصفوفة المحادثات لـ API response
export function formatChatbotConversations(conversations) {
  if (!Array.isArray(conversations)) return [];
  return conversations.map(formatChatbotConversation);
}

// ----------------- User Settings Helpers -----------------

/**
 * Create default user settings record if not present
 */
export async function createDefaultUserSettings(userId) {
  try {
    const existing = await UserSettingsRepository.findByUserId(userId);
    if (existing) return existing;

    const created = await UserSettingsRepository.create({ user_id: userId });
    return created;
  } catch (error) {
    console.error("Error creating default user settings:", error);
    throw error;
  }
}

/**
 * Fetch profile, settings and devices for a user
 */
export async function fetchAllUserSettingsData(userId) {
  try {
    const profile = (await UserProfileRepository.findByUserId(userId)) || {};
    let userSettings = await UserSettingsRepository.findByUserId(userId);
    if (!userSettings) {
      userSettings = await createDefaultUserSettings(userId);
    }
    const userDevices =
      (await UserDevicesRepository.findByUserId(userId)) || [];

    return { profile, userSettings, userDevices };
  } catch (error) {
    console.error("Error fetching all user settings data:", error);
    return { profile: {}, userSettings: null, userDevices: [] };
  }
}

/**
 * Update user settings (creates defaults if missing)
 */
export async function updateUserSettings(userId, data) {
  try {
    let settings = await UserSettingsRepository.findByUserId(userId);
    if (!settings) {
      settings = await createDefaultUserSettings(userId);
    }
    // Only allow updating known settings fields and skip empty updates
    const allowedKeys = [
      "language",
      "theme",
      "timezone",
      "default_mic",
      "default_camera",
      "auto_mute_on_join",
      "video_quality_preference",
      "virtual_background_enabled",
      "virtual_background_url",
      "mirror_video",
      "noise_cancellation_enabled",
      "notification_email",
      "notification_push",
      "notification_sound",
      "default_layout_mode",
      "default_speakers",
      "auto_adjust_mic_volume",
      "echo_cancellation",
      "hd_video_enabled",
      "auto_video_off_on_join",
      "show_meeting_preview",
      "always_show_controls",
      "hardware_acceleration_enabled",
      "font_size",
      "high_contrast_mode",
      "reduced_motion",
      "noise_cancellation",
      "auto_gain_control",
      "default_mic_enabled",
      "default_camera_enabled",
    ];

    const sanitized = {};
    if (data && typeof data === "object") {
      for (const k of allowedKeys) {
        if (Object.prototype.hasOwnProperty.call(data, k)) {
          // Only set if not undefined (allows falsy values like false, 0, "")
          if (typeof data[k] !== "undefined") sanitized[k] = data[k];
        }
      }
    }

    if (Object.keys(sanitized).length === 0) {
      // Nothing to update — return current settings
      return settings;
    }

    const updated = await UserSettingsRepository.update(
      settings.setting_id,
      sanitized
    );
    return updated;
  } catch (error) {
    console.error("Error updating user settings:", error);
    throw error;
  }
}

/**
 * Check if a named feature flag is enabled. It first checks environment variables
 * named FEATURE_<NAME> (case-insensitive), then falls back to the provided default.
 */
export function isFeatureEnabled(featureName, defaultValue = false) {
  try {
    if (!featureName) return !!defaultValue;
    const envVar = process.env[`FEATURE_${String(featureName).toUpperCase()}`];
    if (typeof envVar !== "undefined") {
      return envVar === "1" || envVar.toLowerCase() === "true";
    }
    return !!defaultValue;
  } catch (error) {
    return !!defaultValue;
  }
}

/**
 * Lightweight helper to detect common "no rows" DB errors
 */
export function isNoRowsError(err) {
  if (!err) return false;
  const msg = (err.message || "").toLowerCase();
  return (
    msg.includes("no rows") ||
    msg.includes("no rows in result") ||
    msg.includes("no rows returned")
  );
}
