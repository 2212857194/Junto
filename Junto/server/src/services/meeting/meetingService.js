import RoomsRepository from "../../infra/drizzle/repositories/RoomsRepository.js";
import RoomParticipantsRepository from "../../infra/drizzle/repositories/RoomParticipantsRepository.js";
import WorkspaceMembersRepository from "../../infra/drizzle/repositories/WorkspaceMembersRepository.js";
import WorkspacesRepository from "../../infra/drizzle/repositories/WorkspacesRepository.js";

/**
 * Returns aggregated meetings for a given user across:
 * - rooms where the user is a participant
 * - rooms created by the user
 * - rooms belonging to workspaces the user is a member of
 *
 * The result is split into upcoming and past using scheduled_start_time/scheduled_end_time.
 */
export const getUserAggregatedMeetings = async (
  userId,
  { limit = 1000 } = {}
) => {
  if (!userId) return { upcoming: [], past: [] };

  // 1) Rooms where user is a participant
  const participantRows = await RoomParticipantsRepository.findByUserId(
    userId,
    {
      page: 1,
      limit: 1000,
    }
  );
  const roomIdsFromParticipants = (participantRows || [])
    .map((r) => r.room_id)
    .filter(Boolean);

  // 2) Rooms created by the user
  const createdRooms = await RoomsRepository.findMany({
    where: { created_by: userId },
    limit,
  });
  const createdRoomIds = (createdRooms || [])
    .map((r) => r.room_id)
    .filter(Boolean);

  // 3) Rooms in workspaces the user belongs to
  const memberships = await WorkspaceMembersRepository.findByUserId(userId);
  const workspaceIds = (memberships || [])
    .map((m) => m.workspace_id)
    .filter(Boolean);
  let workspaceRooms = [];
  if (workspaceIds.length > 0) {
    workspaceRooms = await RoomsRepository.findByWorkspaceIds(workspaceIds, {
      limit,
    });
  }
  const workspaceRoomIds = (workspaceRooms || [])
    .map((r) => r.room_id)
    .filter(Boolean);

  // Combine unique room ids
  const allRoomIdsSet = new Set([
    ...roomIdsFromParticipants,
    ...createdRoomIds,
    ...workspaceRoomIds,
  ]);
  const allRoomIds = Array.from(allRoomIdsSet);

  // Fetch room records
  const rooms =
    allRoomIds.length > 0 ? await RoomsRepository.findByIds(allRoomIds) : [];

  // Fetch workspace metadata for tagging
  const workspaceIdsUsed = Array.from(
    new Set((rooms || []).map((r) => r.workspace_id).filter(Boolean))
  );
  const workspaceMap = {};
  if (workspaceIdsUsed.length > 0) {
    const workspaceRecords = await Promise.all(
      workspaceIdsUsed.map((id) => WorkspacesRepository.findById(id))
    );
    (workspaceRecords || []).forEach((w) => {
      if (w && w.workspace_id) workspaceMap[w.workspace_id] = w;
    });
  }

  const now = new Date();
  const upcoming = [];
  const past = [];

  for (const r of rooms) {
    // Only consider scheduled meetings (those with scheduling fields)
    if (!r.is_scheduled) continue;

    const start = r.scheduled_start_time
      ? new Date(r.scheduled_start_time)
      : null;
    const end = r.scheduled_end_time ? new Date(r.scheduled_end_time) : null;

    const meeting = {
      ...r,
      workspace: r.workspace_id ? workspaceMap[r.workspace_id] || null : null,
    };

    // classify
    if (start && start > now) {
      upcoming.push(meeting);
    } else if (end && end < now) {
      past.push(meeting);
    } else if (start && !end && start > now) {
      upcoming.push(meeting);
    } else {
      // fallback: if meeting start is before now -> past
      if (start && start <= now) past.push(meeting);
      else upcoming.push(meeting);
    }
  }

  // Sort upcoming by start asc, past by end desc
  upcoming.sort(
    (a, b) =>
      new Date(a.scheduled_start_time) - new Date(b.scheduled_start_time)
  );
  past.sort(
    (a, b) =>
      new Date(b.scheduled_end_time || b.scheduled_start_time) -
      new Date(a.scheduled_end_time || a.scheduled_start_time)
  );

  return { upcoming, past };
};

export default { getUserAggregatedMeetings };
