import {
  WorkspaceActivityLogRepository,
  RoomsRepository,
  RoomAttendeesRepository,
  WorkspaceFilesRepository,
} from "../../infra/drizzle/repositories/index.js";

export const generateMemberActivityReport = async (workspaceId, opts = {}) => {
  // Returns activity counts per member in the workspace
  const since =
    opts.since || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const data = await WorkspaceActivityLogRepository.findByWorkspaceSince(
    workspaceId,
    since
  );

  const byUser = {};
  (data || []).forEach((row) => {
    const uid = row.user_id || "unknown";
    byUser[uid] = byUser[uid] || { user_id: uid, actions: {}, total: 0 };
    byUser[uid].actions[row.action] =
      (byUser[uid].actions[row.action] || 0) + 1;
    byUser[uid].total += 1;
  });

  return Object.values(byUser);
};

export const generateMeetingAttendanceReport = async (
  workspaceId,
  opts = {}
) => {
  // Summarize meeting attendance for workspace meetings
  const roomsData = await RoomsRepository.findMany({
    where: { workspace_id: workspaceId },
    limit: 10000,
  });
  const roomIds = (roomsData || []).map((r) => r.room_id);

  if (roomIds.length === 0) return [];

  const data = await RoomAttendeesRepository.findByRoomIds(roomIds);

  // Compute attendance counts per meeting
  const byMeeting = {};
  (data || []).forEach((r) => {
    const id = r.room_id;
    if (!byMeeting[id]) byMeeting[id] = { room_id: id, attendees: new Set() };
    byMeeting[id].attendees.add(r.user_id);
  });

  return Object.values(byMeeting).map((m) => ({
    room_id: m.room_id,
    unique_attendees: m.attendees.size,
  }));
};

export const generateFileSharingReport = async (workspaceId, opts = {}) => {
  const data = await WorkspaceFilesRepository.listByWorkspace(workspaceId);

  const totalSize = (data || []).reduce((s, f) => s + (f.size_bytes || 0), 0);
  return {
    total_files: (data || []).length,
    total_size_bytes: totalSize,
    files: data || [],
  };
};

export const generateWeeklyReport = async (workspaceId) => {
  // Aggregate counts for last 7 days
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const [activities, meetings, files] = await Promise.all([
    WorkspaceActivityLogRepository.findByWorkspaceSince(workspaceId, since),
    RoomsRepository.findMany({
      where: { workspace_id: workspaceId },
      limit: 10000,
    }),
    WorkspaceFilesRepository.listByWorkspace(workspaceId),
  ]);

  return {
    activities: (activities || []).filter(
      (a) => new Date(a.created_at) >= new Date(since)
    ),
    meetings: (meetings || []).filter(
      (m) => new Date(m.created_at) >= new Date(since)
    ),
    files: (files || []).filter(
      (f) => new Date(f.created_at) >= new Date(since)
    ),
  };
};

export const exportToJSON = async (reportObject) => {
  return JSON.stringify(reportObject, null, 2);
};

export const exportToCSV = async (rows = []) => {
  if (!Array.isArray(rows)) return null;
  if (rows.length === 0) return "";
  const keys = Object.keys(rows[0]);
  const lines = [keys.join(",")];
  rows.forEach((r) => {
    lines.push(keys.map((k) => JSON.stringify(r[k] ?? "")).join(","));
  });
  return lines.join("\n");
};
