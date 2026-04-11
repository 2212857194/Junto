// server/src/controllers/workspace/workspaceReportsController.js
import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";
import AttendanceRepository from "../../infra/drizzle/repositories/AttendanceRepository.js";
import MessagesRepository from "../../infra/drizzle/repositories/MessagesRepository.js";
import RoomRecordingsRepository from "../../infra/drizzle/repositories/RoomRecordingsRepository.js";
import WorkspaceMembersRepository from "../../infra/drizzle/repositories/WorkspaceMembersRepository.js";
import UserProfileRepository from "../../infra/drizzle/repositories/UserProfileRepository.js";

function parsePeriodToStart(period) {
  // accepts values like '7days', '30days', or numeric days
  if (!period) return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const m = String(period).match(/(\d+)\s*days?/i);
  if (m) {
    const days = parseInt(m[1], 10) || 30;
    return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  }
  // fallback: try parseInt
  const n = parseInt(period, 10);
  if (!isNaN(n)) return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
  return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
}

function formatDateISO(d) {
  if (!d) return null;
  return new Date(d).toISOString();
}

export async function getAttendanceReport(req, res) {
  try {
    const workspaceId = req.params.id;
    const period = req.query.period || "30days";
    const startDate = parsePeriodToStart(period);

    // fetch past meetings/rooms for workspace
    const rooms = await RoomsRepository.findPastMeetings(workspaceId);
    const roomsInPeriod = (rooms || []).filter((r) => {
      const start = r.scheduled_start_time || r.start_time || r.created_at;
      const end = r.scheduled_end_time || r.end_time || r.updated_at;
      if (!start && !end) return false;
      const reference = start || end;
      return new Date(reference) >= startDate;
    });

    const memberCount =
      await WorkspaceMembersRepository.countActiveMembers(workspaceId);

    const membersMap = new Map();
    const meetings = [];

    for (const room of roomsInPeriod) {
      const attendances =
        (await AttendanceRepository.findByRoom(room.room_id, {
          page: 1,
          limit: 10000,
        })) || [];

      // filter by join_time
      const filtered = attendances.filter((a) => {
        return a.join_time && new Date(a.join_time) >= startDate;
      });

      const uniqueUsers = new Set();
      for (const a of filtered) {
        const uid = a.user_id || a.user_email || a.user_name;
        uniqueUsers.add(uid);

        const key = uid;
        if (!membersMap.has(key)) {
          membersMap.set(key, {
            id: a.user_id || null,
            name: a.user_name || a.user_email || "مستخدم",
            avatar: null,
            total_meetings: new Set(),
            attended: 0,
            absent: 0,
            attendance_rate: 0,
            total_hours: 0,
            last_attendance: null,
          });
        }

        const entry = membersMap.get(key);
        entry.attended += 1;
        if (a.total_duration)
          entry.total_hours += Number(a.total_duration) / 60;
        entry.total_meetings.add(room.room_id);
        if (
          !entry.last_attendance ||
          new Date(a.join_time) > new Date(entry.last_attendance)
        ) {
          entry.last_attendance = a.join_time;
        }
      }

      // compute meeting duration if available
      let durationHours = 0;
      const s = room.scheduled_start_time || room.start_time;
      const e = room.scheduled_end_time || room.end_time;
      if (s && e) {
        durationHours = (new Date(e) - new Date(s)) / (1000 * 60 * 60);
      }

      meetings.push({
        id: room.room_id,
        title: room.title,
        date: room.scheduled_start_time || room.start_time || room.created_at,
        attendees: filtered.length,
        duration_hours: durationHours,
      });
    }

    // finalize members array
    const members = [];
    for (const [k, v] of membersMap.entries()) {
      const totalMeetings = v.total_meetings.size;
      v.total_meetings = totalMeetings;
      // attendance_rate = (attended / total_meetings_in_period) * 100
      v.attendance_rate =
        totalMeetings > 0 ? Math.round((v.attended / totalMeetings) * 100) : 0;
      v.total_hours = Math.round((v.total_hours + Number.EPSILON) * 100) / 100;
      v.last_attendance = formatDateISO(v.last_attendance);
      members.push(v);
    }

    const totalMeetings = meetings.length;
    const avgAttendancePercent =
      totalMeetings > 0 && memberCount > 0
        ? Math.round(
            (meetings.reduce((s, m) => s + m.attendees, 0) /
              (totalMeetings * memberCount)) *
              100,
          )
        : 0;

    // determine most active member
    const mostActive = members
      .slice()
      .sort((a, b) => b.attended - a.attended)[0];

    const summary = {
      total_meetings: totalMeetings,
      average_attendance: avgAttendancePercent,
      total_hours:
        Math.round(
          meetings.reduce((s, m) => s + (m.duration_hours || 0), 0) * 100,
        ) / 100,
      most_active_member: mostActive ? mostActive.name : null,
    };

    return res.json({ success: true, summary, members, meetings });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

// Helper to generate attendance report data programmatically
export async function generateAttendanceReportData(
  workspaceId,
  period = "30days",
) {
  const startDate = parsePeriodToStart(period);

  const rooms = await RoomsRepository.findPastMeetings(workspaceId);
  const roomsInPeriod = (rooms || []).filter((r) => {
    const start = r.scheduled_start_time || r.start_time || r.created_at;
    const end = r.scheduled_end_time || r.end_time || r.updated_at;
    if (!start && !end) return false;
    const reference = start || end;
    return new Date(reference) >= startDate;
  });

  const memberCount =
    await WorkspaceMembersRepository.countActiveMembers(workspaceId);

  const membersMap = new Map();
  const meetings = [];

  for (const room of roomsInPeriod) {
    const attendances =
      (await AttendanceRepository.findByRoom(room.room_id, {
        page: 1,
        limit: 10000,
      })) || [];

    const filtered = attendances.filter((a) => {
      return a.join_time && new Date(a.join_time) >= startDate;
    });

    const uniqueUsers = new Set();
    for (const a of filtered) {
      const uid = a.user_id || a.user_email || a.user_name;
      uniqueUsers.add(uid);

      const key = uid;
      if (!membersMap.has(key)) {
        membersMap.set(key, {
          id: a.user_id || null,
          name: a.user_name || a.user_email || "مستخدم",
          avatar: null,
          total_meetings: new Set(),
          attended: 0,
          absent: 0,
          attendance_rate: 0,
          total_hours: 0,
          last_attendance: null,
        });
      }

      const entry = membersMap.get(key);
      entry.attended += 1;
      if (a.total_duration) entry.total_hours += Number(a.total_duration) / 60;
      entry.total_meetings.add(room.room_id);
      if (
        !entry.last_attendance ||
        new Date(a.join_time) > new Date(entry.last_attendance)
      ) {
        entry.last_attendance = a.join_time;
      }
    }

    let durationHours = 0;
    const s = room.scheduled_start_time || room.start_time;
    const e = room.scheduled_end_time || room.end_time;
    if (s && e) {
      durationHours = (new Date(e) - new Date(s)) / (1000 * 60 * 60);
    }

    meetings.push({
      id: room.room_id,
      title: room.title,
      date: room.scheduled_start_time || room.start_time || room.created_at,
      attendees: filtered.length,
      duration_hours: durationHours,
    });
  }

  const members = [];
  for (const [k, v] of membersMap.entries()) {
    const totalMeetings = v.total_meetings.size;
    v.total_meetings = totalMeetings;
    v.attendance_rate =
      totalMeetings > 0 ? Math.round((v.attended / totalMeetings) * 100) : 0;
    v.total_hours = Math.round((v.total_hours + Number.EPSILON) * 100) / 100;
    v.last_attendance = v.last_attendance
      ? new Date(v.last_attendance).toISOString()
      : null;
    members.push(v);
  }

  const totalMeetings = meetings.length;
  const avgAttendancePercent =
    totalMeetings > 0 && memberCount > 0
      ? Math.round(
          (meetings.reduce((s, m) => s + m.attendees, 0) /
            (totalMeetings * memberCount)) *
            100,
        )
      : 0;

  const mostActive = members.slice().sort((a, b) => b.attended - a.attended)[0];

  const summary = {
    total_meetings: totalMeetings,
    average_attendance: avgAttendancePercent,
    total_hours:
      Math.round(
        meetings.reduce((s, m) => s + (m.duration_hours || 0), 0) * 100,
      ) / 100,
    most_active_member: mostActive ? mostActive.name : null,
  };

  return { summary, members, meetings };
}

export async function getEngagementReport(req, res) {
  try {
    const workspaceId = req.params.id;
    const period = req.query.period || "30days";
    const startDate = parsePeriodToStart(period);

    const rooms = await RoomsRepository.findPastMeetings(workspaceId);
    const roomsInPeriod = (rooms || []).filter((r) => {
      const start = r.scheduled_start_time || r.start_time || r.created_at;
      return start && new Date(start) >= startDate;
    });

    const chatIds = (roomsInPeriod || []).map((r) => r.chat_id).filter(Boolean);

    const totalMessages = await MessagesRepository.countByChatIdsSince(
      chatIds,
      startDate,
    );

    // aggregate engagement from attendance (messages_sent, questions_asked, total_duration)
    let totalVoiceTime = 0;
    let totalQuestions = 0;
    let totalScreenShares = 0; // best-effort (not available directly)

    const participantMap = new Map();

    for (const room of roomsInPeriod) {
      const attendances =
        (await AttendanceRepository.findByRoom(room.room_id, {
          page: 1,
          limit: 10000,
        })) || [];

      const filtered = attendances.filter(
        (a) => a.join_time && new Date(a.join_time) >= startDate,
      );

      for (const a of filtered) {
        const uid = a.user_id || a.user_email || a.user_name;
        if (!participantMap.has(uid)) {
          participantMap.set(uid, {
            id: a.user_id || null,
            name: a.user_name || a.user_email || "مستخدم",
            messages: 0,
            voice_time: 0,
            score: 0,
          });
        }
        const p = participantMap.get(uid);
        p.messages += a.messages_sent || 0;
        p.voice_time += (a.total_duration || 0) / 60;
        p.score += (a.messages_sent || 0) + (a.total_duration || 0) / 60;
        totalVoiceTime += (a.total_duration || 0) / 60;
        totalQuestions += a.questions_asked || 0;
      }
    }

    const top_participants = Array.from(participantMap.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);

    // build trends per day
    const trendsMap = new Map();
    const now = new Date();
    for (let d = new Date(startDate); d <= now; d.setDate(d.getDate() + 1)) {
      const key = d.toISOString().slice(0, 10);
      trendsMap.set(key, {
        period: key,
        messages: 0,
        voice: 0,
        screen_shares: 0,
      });
    }

    // fill trends
    for (const room of roomsInPeriod) {
      const attendances =
        (await AttendanceRepository.findByRoom(room.room_id, {
          page: 1,
          limit: 10000,
        })) || [];
      const filtered = attendances.filter(
        (a) => a.join_time && new Date(a.join_time) >= startDate,
      );
      for (const a of filtered) {
        const key = new Date(a.join_time).toISOString().slice(0, 10);
        const t = trendsMap.get(key);
        if (t) {
          t.messages += a.messages_sent || 0;
          t.voice += (a.total_duration || 0) / 60;
        }
      }
    }

    const trends = Array.from(trendsMap.values());

    const metrics = {
      total_messages: totalMessages || 0,
      screen_shares: totalScreenShares || 0,
      voice_participation: Math.round(totalVoiceTime) || 0,
      reactions: 0,
    };

    return res.json({ success: true, trends, metrics, top_participants });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

export async function getMembersReport(req, res) {
  try {
    const workspaceId = req.params.id;
    const period = req.query.period || "90days";
    const startDate = parsePeriodToStart(period);

    const members =
      await WorkspaceMembersRepository.findByWorkspaceId(workspaceId);
    const memberIds = (members || []).map((m) => m.user_id).filter(Boolean);

    // fetch attendance activity for workspace rooms in period
    const rooms = await RoomsRepository.findPastMeetings(workspaceId);
    const roomsInPeriod = (rooms || []).filter((r) => {
      const start = r.scheduled_start_time || r.start_time || r.created_at;
      return start && new Date(start) >= startDate;
    });

    const activity = [];

    for (const mem of members) {
      let totalMeetings = 0;
      let totalVoice = 0;
      let chatMessages = 0;
      let screenShares = 0;
      let lastActive = null;

      for (const room of roomsInPeriod) {
        const attendances =
          (await AttendanceRepository.findByRoom(room.room_id, {
            page: 1,
            limit: 10000,
          })) || [];
        const filtered = attendances.filter(
          (a) =>
            a.join_time &&
            new Date(a.join_time) >= startDate &&
            a.user_id === mem.user_id,
        );
        if (filtered.length > 0) {
          totalMeetings += filtered.length;
          for (const a of filtered) {
            totalVoice += (a.total_duration || 0) / 60;
            chatMessages += a.messages_sent || 0;
            if (!lastActive || new Date(a.join_time) > new Date(lastActive))
              lastActive = a.join_time;
          }
        }
      }

      activity.push({
        user_id: mem.user_id,
        name: mem.user_name || mem.display_name || null,
        role: mem.role,
        last_active: lastActive ? formatDateISO(lastActive) : null,
        meetings_attended: totalMeetings,
        voice_participation: Math.round(totalVoice),
        chat_messages: chatMessages,
        screen_shares: screenShares,
        participation_score:
          totalMeetings + chatMessages + Math.round(totalVoice),
        status: totalMeetings > 0 ? "active" : "inactive",
      });
    }

    // basic participation analysis
    const participation_analysis = {
      very_active: activity.filter((a) => a.participation_score >= 50).length,
      active: activity.filter(
        (a) => a.participation_score >= 10 && a.participation_score < 50,
      ).length,
      low_active: activity.filter(
        (a) => a.participation_score > 0 && a.participation_score < 10,
      ).length,
      inactive: activity.filter((a) => a.participation_score === 0).length,
    };

    const inactive_members = activity.filter((a) => a.status === "inactive");

    return res.json({
      success: true,
      members_activity: activity,
      participation_analysis,
      inactive_members,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

export async function getMeetingsReport(req, res) {
  try {
    const workspaceId = req.params.id;
    const period = req.query.period || "90days";
    const startDate = parsePeriodToStart(period);

    const meetings = await RoomsRepository.findPastMeetings(workspaceId);
    const meetingsInPeriod = (meetings || []).filter((m) => {
      const start = m.scheduled_start_time || m.start_time || m.created_at;
      return start && new Date(start) >= startDate;
    });

    const statistics = {
      total_meetings: meetingsInPeriod.length,
      total_duration: Math.round(
        meetingsInPeriod.reduce((s, m) => {
          const sT = m.scheduled_start_time || m.start_time;
          const eT = m.scheduled_end_time || m.end_time;
          if (sT && eT) return s + (new Date(eT) - new Date(sT)) / (1000 * 60);
          return s;
        }, 0) / 60,
      ),
      average_duration:
        meetingsInPeriod.length > 0
          ? Math.round(
              meetingsInPeriod.reduce((s, m) => {
                const sT = m.scheduled_start_time || m.start_time;
                const eT = m.scheduled_end_time || m.end_time;
                if (sT && eT)
                  return s + (new Date(eT) - new Date(sT)) / (1000 * 60);
                return s;
              }, 0) / meetingsInPeriod.length,
            )
          : 0,
      average_participants: 0,
    };

    // usage analysis: approximate from recordings and room flags
    const usage_analysis = {
      screen_share_percentage: 0,
      recording_percentage: 0,
      ai_usage_percentage: 0,
      file_share_percentage: 0,
    };

    const meetings_list = meetingsInPeriod.map((m) => ({
      id: m.room_id,
      title: m.title,
      description: m.agenda_data ? JSON.stringify(m.agenda_data) : null,
      date: m.scheduled_start_time || m.start_time || m.created_at,
      duration:
        m.scheduled_start_time && m.scheduled_end_time
          ? Math.round(
              (new Date(m.scheduled_end_time) -
                new Date(m.scheduled_start_time)) /
                (1000 * 60),
            )
          : 0,
      participants: 0,
      recorded: Boolean(m.enable_recording),
      recording_url: null,
      ai_summary: false,
      ai_summary_url: null,
    }));

    return res.json({
      success: true,
      statistics,
      meetings_list,
      usage_analysis,
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

export async function exportReport(req, res) {
  try {
    const workspaceId = req.params.id;
    const { reportType } = req.params;
    // Support CSV and PDF export for implemented reports
    const format = (req.query.format || "csv").toLowerCase();

    // Simple CSV payload for basic exports
    if (format === "csv") {
      let payload = `workspace_id,report_type\n${workspaceId},${reportType}`;
      if (reportType === "attendance") {
        payload = `workspace_id,report_type\n${workspaceId},attendance`;
      }
      res.setHeader("Content-Type", "text/csv");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename=workspace_${workspaceId}_${reportType}_report.csv`,
      );
      return res.send(payload);
    }

    if (format === "pdf") {
      // generate a simple PDF report using pdfkit
      try {
        const PDFDocument = (await import("pdfkit")).default;
        const doc = new PDFDocument({ size: "A4", margin: 50 });
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename=workspace_${workspaceId}_${reportType}_report.pdf`,
        );
        doc.pipe(res);
        doc
          .fontSize(18)
          .text(`Workspace Report: ${reportType}`, { align: "left" });
        doc.moveDown();
        doc.fontSize(12).text(`Workspace ID: ${workspaceId}`);
        doc.text(`Generated At: ${new Date().toISOString()}`);
        doc.moveDown();

        // usable page width
        const usableWidth =
          doc.page.width - doc.page.margins.left - doc.page.margins.right;

        if (reportType === "attendance") {
          const { summary, members, meetings } =
            await generateAttendanceReportData(
              workspaceId,
              req.query.period || "30days",
            );

          doc
            .fontSize(14)
            .text("Attendance Report Summary", { underline: true });
          doc.moveDown();
          doc.fontSize(10).text(`Total meetings: ${summary.total_meetings}`);
          doc.text(`Average attendance: ${summary.average_attendance}%`);
          doc.text(`Total meeting hours: ${summary.total_hours}`);
          doc.text(
            `Most active member: ${summary.most_active_member || "N/A"}`,
          );
          doc.moveDown();

          // Members table
          const cols = [0.28, 0.12, 0.12, 0.12, 0.14, 0.22]; // relative widths
          const colWidths = cols.map((p) => Math.floor(usableWidth * p));

          function drawTableHeader() {
            doc.fontSize(11).font("Helvetica-Bold");
            let x = doc.x;
            doc.text("Name", x, doc.y, { width: colWidths[0] });
            x += colWidths[0];
            doc.text("Meetings", x, doc.y, { width: colWidths[1] });
            x += colWidths[1];
            doc.text("Attended", x, doc.y, { width: colWidths[2] });
            x += colWidths[2];
            doc.text("Hours", x, doc.y, { width: colWidths[3] });
            x += colWidths[3];
            doc.text("Attendance %", x, doc.y, { width: colWidths[4] });
            x += colWidths[4];
            doc.text("Last Attendance", x, doc.y, { width: colWidths[5] });
            doc.moveDown();
            doc.font("Helvetica");
          }

          drawTableHeader();

          // members rows
          for (const m of members) {
            if (doc.y > doc.page.height - doc.page.margins.bottom - 80) {
              doc.addPage();
              drawTableHeader();
            }
            let x = doc.x;
            doc
              .fontSize(10)
              .text(String(m.name || "-"), x, doc.y, { width: colWidths[0] });
            x += colWidths[0];
            doc.text(String(m.total_meetings || 0), x, doc.y, {
              width: colWidths[1],
            });
            x += colWidths[1];
            doc.text(String(m.attended || 0), x, doc.y, {
              width: colWidths[2],
            });
            x += colWidths[2];
            doc.text(String(m.total_hours || 0), x, doc.y, {
              width: colWidths[3],
            });
            x += colWidths[3];
            doc.text(
              String(m.attendance_rate != null ? m.attendance_rate + "%" : "-"),
              x,
              doc.y,
              { width: colWidths[4] },
            );
            x += colWidths[4];
            doc.text(String(m.last_attendance || "-"), x, doc.y, {
              width: colWidths[5],
            });
            doc.moveDown();
          }

          // Meetings table
          doc.addPage();
          doc.fontSize(14).text("Meetings", { underline: true });
          doc.moveDown();

          const meetingCols = [0.2, 0.5, 0.15, 0.15];
          const meetingColWidths = meetingCols.map((p) =>
            Math.floor(usableWidth * p),
          );

          function drawMeetingHeader() {
            doc.fontSize(11).font("Helvetica-Bold");
            let x = doc.x;
            doc.text("Date", x, doc.y, { width: meetingColWidths[0] });
            x += meetingColWidths[0];
            doc.text("Title", x, doc.y, { width: meetingColWidths[1] });
            x += meetingColWidths[1];
            doc.text("Duration", x, doc.y, { width: meetingColWidths[2] });
            x += meetingColWidths[2];
            doc.text("Attendees", x, doc.y, { width: meetingColWidths[3] });
            doc.moveDown();
            doc.font("Helvetica");
          }

          drawMeetingHeader();

          let rowIndex = 0;
          for (const mt of meetings) {
            if (doc.y > doc.page.height - doc.page.margins.bottom - 80) {
              doc.addPage();
              drawMeetingHeader();
            }

            const rowHeight = 16;
            const rowY = doc.y;
            if (rowIndex % 2 === 0) {
              doc.save();
              doc.fillColor("#eeeeee");
              doc.rect(doc.x, rowY - 2, usableWidth, rowHeight).fill();
              doc.restore();
            }

            let x = doc.x;
            const dateText = mt.date
              ? new Date(mt.date).toISOString().slice(0, 19).replace("T", " ")
              : "-";
            doc
              .fontSize(10)
              .text(dateText, x, doc.y, { width: meetingColWidths[0] });
            x += meetingColWidths[0];
            doc.text(String(mt.title || "-"), x, doc.y, {
              width: meetingColWidths[1],
            });
            x += meetingColWidths[1];
            doc.text(
              String(Math.round((mt.duration_hours || 0) * 60) + "m"),
              x,
              doc.y,
              { width: meetingColWidths[2] },
            );
            x += meetingColWidths[2];
            doc.text(String(mt.attendees || 0), x, doc.y, {
              width: meetingColWidths[3],
            });
            doc.moveDown();
            rowIndex++;
          }
        } else if (reportType === "engagement") {
          doc
            .fontSize(14)
            .text("Engagement Report Summary", { underline: true });
          doc.moveDown();
          doc
            .fontSize(10)
            .text("High level engagement metrics exported as PDF.");
        } else {
          doc
            .fontSize(12)
            .text(
              "Report content not available in PDF format. Use CSV for raw data.",
            );
        }

        doc.end();
        return;
      } catch (e) {
        console.error("PDF generation error:", e);
        return res
          .status(500)
          .json({ success: false, error: "Failed to generate PDF" });
      }
    }

    return res
      .status(400)
      .json({ success: false, error: "Unsupported export format" });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}

export async function scheduleReport(req, res) {
  try {
    const workspaceId = req.params.id;
    const payload = req.body;
    // persist scheduled report if repository exists
    try {
      const ScheduledReportsRepository = (
        await import("../../infra/drizzle/repositories/ScheduledReportsRepository.js")
      ).default;
      const rec = await ScheduledReportsRepository.create({
        workspace_id: workspaceId,
        ...payload,
      });
      return res.json({ success: true, scheduled: true, record: rec });
    } catch (e) {
      // If no repository or creation failed, still return accepted but without creating stubs
      return res.json({
        success: true,
        scheduled: false,
        workspace_id: workspaceId,
        payload,
      });
    }
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}
